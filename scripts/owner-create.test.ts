import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { accounts, users } from "#/modules/foundation/schema.ts"
import { freshDatabase } from "#test/support/database.ts"
import { base32, totp } from "./lib/totp.ts"
import { isForTheLiveApp, ownerCreate, qrLines } from "./owner-create.ts"

const PASSWORD = "correct horse battery"

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})

/** Answers each question with the next answer of its kind. */
function typing(answers: {
  email?: string[]
  password?: string[]
  code?: ((right: string) => string)[]
}) {
  const said: string[] = []
  const hidden: string[] = []
  const email = [...(answers.email ?? ["owner@example.com"])]
  const password = [...(answers.password ?? [PASSWORD, PASSWORD])]
  const code = [...(answers.code ?? [(right: string) => right])]
  const next = <T>(list: T[]): T => {
    const answer = list.shift()
    if (answer === undefined) throw new Error("asked once too often")
    return answer
  }
  return {
    said,
    hidden,
    terminal: {
      say: (line: string) => void said.push(line),
      ask: async (question: string) => {
        if (question.startsWith("Email")) return next(email)
        // The key as the terminal shows it, for typing it over by hand.
        const key = said.join("\n").match(/[A-Z2-7]{52}/)?.[0] ?? ""
        return next(code)(totp(fromBase32(key), Date.now()))
      },
      askHidden: async (question: string) => {
        hidden.push(question)
        return next(password)
      },
    },
  }
}

function fromBase32(text: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  const bits = text
    .split("")
    .map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0"))
    .join("")
  return (bits.match(/.{8}/g) ?? [])
    .map((byte) => String.fromCharCode(Number.parseInt(byte, 2)))
    .join("")
}

const secret = async () => "a secret for tests only, 0123456789"

describe("ownerCreate", () => {
  test("makes the owner, and shows the backup codes once", async () => {
    const { terminal, said } = typing({})
    expect(await ownerCreate(db, terminal, secret)).toBe(true)
    expect(await db.$count(users)).toBe(1)
    const codes = said.join("\n").match(/\b[a-z0-9]{5}-[a-z0-9]{5}\b/g)
    expect(new Set(codes).size).toBe(10)
  })

  test("never shows the password", async () => {
    const { terminal, said, hidden } = typing({})
    await ownerCreate(db, terminal, secret)
    expect(hidden).toHaveLength(2)
    expect(said.join("\n")).not.toContain(PASSWORD)
  })

  test("asks again for an email that isn't one, and keeps it as sign-in looks it up", async () => {
    const { terminal } = typing({ email: ["owner", " Owner@Example.com "] })
    await ownerCreate(db, terminal, secret)
    const rows = await db.select({ email: users.email }).from(users)
    expect(rows).toEqual([{ email: "owner@example.com" }])
  })

  test.each([
    ["short", ["elevenchars", PASSWORD, PASSWORD]],
    ["too long", ["x".repeat(129), PASSWORD, PASSWORD]],
    [
      "typed differently",
      [PASSWORD, "correct horse batterY", PASSWORD, PASSWORD],
    ],
  ])("asks again for a password that is %s", async (_, password) => {
    const { terminal } = typing({ password })
    expect(await ownerCreate(db, terminal, secret)).toBe(true)
  })

  test("nothing is saved before the app shows the right code", async () => {
    const counts: number[] = []
    const { terminal, said } = typing({
      code: [() => "000000x", (right) => right],
    })
    const ask = terminal.ask
    terminal.ask = async (question) => {
      counts.push(await db.$count(users))
      return await ask(question)
    }
    await ownerCreate(db, terminal, secret)
    expect(counts).toEqual([0, 0, 0])
    expect(said.join("\n")).toContain("doesn't match")
  })

  test("with an owner already there, asks nothing and leaves the secret alone", async () => {
    await ownerCreate(db, typing({}).terminal, secret)
    const { terminal, said } = typing({ email: [], password: [], code: [] })
    const replaced = async () => {
      throw new Error("a new secret makes the owner's authenticator unreadable")
    }
    expect(await ownerCreate(db, terminal, replaced)).toBe(false)
    expect(said.join("\n")).toContain("already has an owner")
  })

  test("nor when one was made meanwhile, in another terminal", async () => {
    const { terminal } = typing({})
    const askHidden = terminal.askHidden
    let another = false
    terminal.askHidden = async (question) => {
      if (!another) another = await ownerCreate(db, typing({}).terminal, secret)
      return await askHidden(question)
    }
    const replaced = async () => {
      throw new Error("a new secret makes the owner's authenticator unreadable")
    }
    expect(await ownerCreate(db, terminal, replaced)).toBe(false)
    expect(await db.$count(users)).toBe(1)
  })

  test("no secret, no owner", async () => {
    const failing = async () => {
      throw new Error("void secret put failed")
    }
    await expect(ownerCreate(db, typing({}).terminal, failing)).rejects.toThrow(
      "void secret put failed"
    )
    expect(await db.$count(accounts)).toBe(0)
  })
})

test.each([
  ["live", true],
  ["", false],
  ["yes", false],
])("answering %j to the warning about the live app: %s", async (typed, go) => {
  const said: string[] = []
  const say = (line: string) => void said.push(line)
  expect(await isForTheLiveApp({ say, ask: async () => typed })).toBe(go)
  expect(said.join("\n")).toContain("BETTER_AUTH_SECRET")
})

test("the QR code is dark on light whatever the terminal's colours, and fits 80 columns", () => {
  const lines = qrLines(
    `otpauth://totp/Driftnet:${"o".repeat(30)}%40example.com?secret=${base32("s".repeat(32))}&issuer=Driftnet&digits=6&period=30`
  )
  expect(lines.length).toBeLessThan(35)
  // White ink on black paper: the renderer draws the light squares.
  const [start, end] = ["\u001B[38;5;231;48;5;16m", "\u001B[0m"]
  for (const line of lines) {
    expect(line.startsWith(start) && line.endsWith(end)).toBe(true)
    const squares = line.slice(start.length, -end.length)
    expect(squares).toMatch(/^[█▀▄ ]{41,80}$/)
  }
})
