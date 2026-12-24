import { DrizzleQueryError } from "drizzle-orm/errors"
import { describe, expect, test } from "vite-plus/test"
import {
  MAX_LOG_TEXT,
  redactError,
  redactMessage,
  redactStack,
  redactText,
} from "./redact.ts"

describe("redactText", () => {
  test("replaces emails", () => {
    expect(redactText("sent to jane.doe+leads@example.co.uk today")).toBe(
      "sent to [email] today"
    )
  })

  test("replaces query strings but keeps the path", () => {
    expect(
      redactText("GET https://app.example.com/verify?token=abc&x=1 ok")
    ).toBe("GET https://app.example.com/verify?[query] ok")
    expect(redactText("is it working? yes")).toBe("is it working? yes")
  })

  test.each([
    ["Bearer abc.def-ghi_123", "[token]"],
    ["sk-or-v1-0123456789abcdef0123456789abcdef", "[token]"],
    // Assembled at runtime: a literal shaped like a real GitHub token trips
    // the secret scan, and this is a fake.
    [["gh", "p_0123456789abcdefghijABCDEFGHIJ012345"].join(""), "[token]"],
    ["re_123456789_abcdefghijklmnop", "[token]"],
    // A fake JWT, assembled so secret scanners don't read it as a real one.
    [
      ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxIn0", "c2lnbmF0dXJl"].join("."),
      "[token]",
    ],
    ["a8F3kL9mQ2xZ7pR4tW6yB1nC5vD0eG8hJ3", "[token]"],
  ])("replaces the token in %s", (token, expected) => {
    expect(redactText(`key ${token} end`)).toBe(`key ${expected} end`)
  })

  test("keeps UUIDs (request and record ids) readable", () => {
    const id = "01938f5e-7c1a-7b2e-9f00-1a2b3c4d5e6f"
    expect(redactText(`request ${id}`)).toBe(`request ${id}`)
  })

  test.each([
    ["call +44 7700 900123 now", "call [phone] now"],
    ["call (555) 010-0199 now", "call [phone] now"],
    ["ring 555 010 0199", "ring [phone]"],
    ["IBAN DE89 3704 0044 0532 0130 00 ok", "IBAN [iban] ok"],
    ["auth Basic dXNlcjpwYXNzd29yZA== ok", "auth [token] ok"],
    ["mail jane%40example.com ok", "mail [email] ok"],
    [
      "https://h.com/reset#token=abc123 ok",
      "https://h.com/reset#[fragment] ok",
    ],
  ])("redacts %s", (input, expected) => {
    expect(redactText(input)).toBe(expected)
  })

  test.each([
    "2026-12-12T10:00:00.000Z",
    "1970-01-01",
    "192.168.1.1",
    "v1.65.2",
    "01938f5e-7c1a-7b2e-9f00-1a2b3c4d5e6f",
    "a.js:120:15",
    "durationMs 1765000000123",
  ])("leaves %s alone", (input) => {
    expect(redactText(input)).toBe(input)
  })

  test("an email or token at the cut is still redacted", () => {
    const out = redactText(`${"a".repeat(MAX_LOG_TEXT - 10)} jane@example.com`)
    expect(out).not.toContain("jane")
    expect(out).not.toContain("exam")
    expect(out.length).toBeLessThanOrEqual(MAX_LOG_TEXT + 10)
  })

  test("cuts length first", () => {
    const out = redactText("x".repeat(MAX_LOG_TEXT + 500))
    expect(out.length).toBeLessThanOrEqual(MAX_LOG_TEXT + 10)
    expect(out.endsWith("…[cut]")).toBe(true)
  })

  test("200,000 characters redact in under 50 ms", () => {
    const big = "lead jane@example.com wrote ?q=1 "
      .repeat(6100)
      .slice(0, 200_000)
    const start = performance.now()
    redactText(big)
    expect(performance.now() - start).toBeLessThan(50)
  })
})

describe("redactError", () => {
  test("keeps error text only up to its first quote", () => {
    const e = new Error('invalid input "jane@example.com" for field')
    expect(redactError(e).message).toBe("invalid input")
  })

  test("a Drizzle query error logs no param values", () => {
    const e = new Error(
      "Failed query: insert into leads (email) values ($1)\nparams: jane@example.com,555-0100"
    )
    const out = JSON.stringify(redactError(e))
    expect(out).not.toContain("jane@example.com")
    expect(out).not.toContain("555-0100")
    expect(redactError(e).message).toBe(
      "Failed query: insert into leads (email) values ($1)"
    )
  })

  test("keeps the name, a pg error code and at most 5 stack frames", () => {
    const e = Object.assign(new TypeError("boom"), { code: "23505" })
    const out = redactError(e)
    expect(out.name).toBe("TypeError")
    expect(out.code).toBe("23505")
    expect(out.stack?.split("\n").length ?? 0).toBeLessThanOrEqual(5)
    expect(out.stack ?? "").not.toContain("boom")
  })

  test("the error name is redacted and kept short", () => {
    const e = new Error("x")
    e.name = `Lead jane@example.com ${"N".repeat(200)}`
    expect(redactError(e).name).not.toContain("jane")
    expect(redactError(e).name.length).toBeLessThanOrEqual(70)
  })

  test("non-Error values become a short description", () => {
    expect(redactError("x@y.com failed")).toEqual({
      name: "NonError",
      message: "[email] failed",
    })
  })
})

describe("redactMessage and redactStack (browser reports)", () => {
  test("a message keeps text up to its first quote, redacted", () => {
    expect(
      redactMessage(
        `SyntaxError: Unexpected token 'J', "Jane Smith, +44..." is not valid JSON`
      )
    ).toBe("SyntaxError: Unexpected token")
  })

  test("a stack keeps at most 5 frames, Chrome or Firefox style", () => {
    const chrome = [
      "TypeError: lead Jane Smith",
      ...Array.from(
        { length: 7 },
        (_, i) => `    at f${i} (https://a.test/a.js:${i}:1)`
      ),
    ].join("\n")
    const firefox = "f@https://a.test/a.js:1:2\ng@https://a.test/a.js:3:4"
    expect(redactStack(chrome)?.split("\n")).toHaveLength(5)
    expect(redactStack(chrome)).not.toContain("Jane")
    expect(redactStack(firefox)).toBe(firefox)
    expect(redactStack("no frames here")).toBeUndefined()
  })
})

describe("named secrets (DN-39)", () => {
  test.each([
    ["password=hunter2 at x", "password=[secret] at x"],
    ["DB_PASSWORD: hunter2", "DB_PASSWORD: [secret]"],
    ["api_key: abc, next", "api_key: [secret], next"],
    ["x-api-key=abc;b=1", "x-api-key=[secret];b=1"],
    ['{"clientSecret":"a b c","n":1}', '{"clientSecret":[secret],"n":1}'],
    ["authorization: Digest abc", "authorization: [secret]"],
    ["Cookie: a=1; b=2\nnext", "Cookie: [secret]\nnext"],
    ["Bearer token=abc", "[token]"],
  ])("%s", (text, redacted) => {
    expect(redactText(text)).toBe(redacted)
    expect(redactText(redacted)).toBe(redacted)
  })

  test.each(["maxTokens: 500", "the token has expired", "2 passwords", "a: b"])(
    "%s stays",
    (text) => {
      expect(redactText(text)).toBe(text)
    }
  )

  test("a long run of them is still quick", () => {
    const started = performance.now()
    redactText("password".repeat(25_000))
    redactText("token=".repeat(33_000))
    expect(performance.now() - started).toBeLessThan(50)
  })
})

describe("what caused an error (DN-39)", () => {
  test("is kept, three deep, without stacks", () => {
    const at = (depth: number): Error =>
      new Error(`level ${depth}`, depth < 9 ? { cause: at(depth + 1) } : {})
    const pg = Object.assign(new Error("refused jane@example.com"), {
      code: "42501",
    })
    expect(redactError(new Error("query", { cause: pg })).cause).toEqual({
      name: "Error",
      message: "refused [email]",
      code: "42501",
    })
    const { cause } = redactError(at(0))
    expect(cause?.cause?.cause?.message).toBe("level 3")
    expect(cause?.cause?.cause?.cause).toBeUndefined()
    expect(redactError(new Error("a", { cause: "b" })).cause).toEqual({
      name: "NonError",
      message: "b",
    })
  })

  test("an error that caused itself ends", () => {
    const loop = new Error("loop")
    loop.cause = loop
    expect(redactError(loop).cause?.cause?.cause?.cause).toBeUndefined()
  })
})

describe("from DN-39's review", () => {
  test.each([
    ["password=user@mail.com!Secret1", "password=[secret]"],
    ["password=p@ss.word#1 x", "password=[secret] x"],
    ["password=+441234567890!abc", "password=[secret]"],
    ["passphrase: 'a b' x", "passphrase: [secret] x"],
    ['secret="cut off here', "secret=[secret]"],
    [
      "session_id=abc&credentials=def",
      "session_id=[secret]&credentials=[secret]",
    ],
    ["pwd=hunter2 passwd=hunter2", "pwd=[secret] passwd=[secret]"],
    ["password_hash=abc", "password_hash=[secret]"],
    ["password => hunter2", "password => [secret]"],
    ['{\\"password\\":\\"hunter2\\"}', '{\\"password\\":[secret]}'],
    [
      "postgres://app:hunter2@localhost:5432/x",
      "postgres://[secret]@localhost:5432/x",
    ],
    ["Unexpected token: foo", "Unexpected token: foo"],
    ['{"password":["hunter2","b"]}', '{"password":[secret]}'],
    ["password=abc!jane@mail.com!def", "password=[secret]"],
    ['password="a\\"tail" z', "password=[secret] z"],
    ['password="a"b z', "password=[secret] z"],
    [
      '{"passwordHash":"zz9","tokenValue":1}',
      '{"passwordHash":[secret],"tokenValue":[secret]}',
    ],
    ['{"password":[1,2]}', '{"password":[secret]}'],
    ['{"password":{"hash":"zz9"}}', '{"password":[secret]}'],
    ["token_count: 5 of 10", "token_count: 5 of 10"],
    [
      "https://api.example.com?email=jane@x.com&key=abc123",
      "https://api.example.com?[query]",
    ],
    [
      "https://api.example.com#to=jane@x.com&key=abc",
      "https://api.example.com#[fragment]",
    ],
    [
      '{"url":"https://x.com","to":"jane@y.com","status":500}',
      '{"url":"https://x.com","to":"[email]","status":500}',
    ],
  ])("%s", (text, redacted) => {
    expect(redactText(text)).toBe(redacted)
    expect(redactText(redacted)).toBe(redacted)
  })

  test("a query's SQL never reaches a line, quoted names or not", () => {
    const drizzles = new DrizzleQueryError(
      "select x from notes where note = 5",
      ["Jane"],
      new Error("no such table")
    )
    const said = {
      name: "Error",
      message: "Failed query",
      cause: { name: "Error", message: "no such table" },
    }
    expect(redactError(drizzles)).toMatchObject(said)
    const ours = new Error("query x failed", { cause: drizzles })
    expect(redactError(ours).cause).toEqual(said)
  })

  test("an error with only a query, or only params, keeps its words", () => {
    for (const field of [{ query: "x.y" }, { params: ["x"] }])
      expect(redactError(Object.assign(new Error("no"), field)).message).toBe(
        "no"
      )
  })

  const trap = (field: string) =>
    Object.defineProperty(new Error("m"), field, {
      get() {
        throw new Error("no")
      },
    })
  test.each([
    [
      "a bare object as the cause",
      new Error("m", { cause: Object.create(null) }),
    ],
    ["a cause that throws when read", trap("cause")],
    ["a message that throws when read", trap("message")],
    ["a name that throws when read", trap("name")],
    ["a code that throws when read", trap("code")],
    ["a stack that throws when read", trap("stack")],
    [
      "a message that is an object",
      Object.assign(new Error("m"), { message: {} }),
    ],
    [
      "no message at all",
      Object.assign(new Error("m"), { message: undefined }),
    ],
    ["nothing but a bare object", Object.create(null)],
  ])("%s: a line all the same", (_, error: unknown) => {
    expect(redactError(error)).toMatchObject({
      name: expect.any(String),
      message: expect.any(String),
    })
  })
})
