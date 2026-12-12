import { describe, expect, test } from "vite-plus/test"
import { MAX_LOG_TEXT, redactError, redactText } from "./redact.ts"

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

  test("non-Error values become a short description", () => {
    expect(redactError("x@y.com failed")).toEqual({
      name: "NonError",
      message: "[email] failed",
    })
  })
})
