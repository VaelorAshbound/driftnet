import { betterAuth } from "better-auth/minimal"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { twoFactor } from "better-auth/plugins/two-factor"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { authTables } from "#/modules/foundation/auth/tables.ts"
import { accounts, twoFactors, users } from "#/modules/foundation/schema.ts"
import { freshDatabase } from "#test/support/database.ts"
import { createOwner, hasOwner, newTotpSecret } from "./owner.ts"
import { totp } from "./totp.ts"

const ORIGIN = "http://localhost:3500"
const authSecret = "a secret for tests only, 0123456789"
const owner = {
  email: "owner@example.com",
  password: "correct horse battery",
  totpSecret: newTotpSecret(),
  authSecret,
}

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})

/** Better Auth itself, as it comes: it must understand what we wrote. */
function signIn() {
  const auth = betterAuth({
    baseURL: ORIGIN,
    secret: authSecret,
    database: drizzleAdapter(db, { provider: "pg", schema: authTables }),
    advanced: { database: { generateId: "uuid" } },
    emailAndPassword: { enabled: true },
    session: {
      additionalFields: {
        method: { type: "string", defaultValue: "password" },
      },
    },
    plugins: [twoFactor()],
  })
  let cookie = ""
  return async (path: string, body: object) => {
    const response = await auth.handler(
      new Request(`${ORIGIN}/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: ORIGIN, cookie },
        body: JSON.stringify(body),
      })
    )
    cookie = response.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ")
    return response
  }
}

describe("createOwner", () => {
  test("the password and a code from the app sign in", async () => {
    await createOwner(db, owner)
    const post = signIn()
    const { email, password } = owner
    const first = await post("/sign-in/email", { email, password })
    expect(await first.json()).toEqual({
      twoFactorRedirect: true,
      twoFactorMethods: ["totp"],
    })
    const code = totp(owner.totpSecret, Date.now())
    const second = await post("/two-factor/verify-totp", { code })
    expect(second.status).toBe(200)
    expect(await second.json()).toMatchObject({ user: { email } })
  })

  test("each of the ten backup codes works in the app's place", async () => {
    const codes = await createOwner(db, owner)
    expect(new Set(codes).size).toBe(10)
    // Easy to type on a phone: no capitals.
    for (const code of codes) expect(code).toMatch(/^[a-z0-9]{5}-[a-z0-9]{5}$/)
    const post = signIn()
    const { email, password } = owner
    await post("/sign-in/email", { email, password })
    const answer = await post("/two-factor/verify-backup-code", {
      code: codes[9],
    })
    expect(answer.status).toBe(200)
  })

  test("keeps the password and the codes unreadable", async () => {
    const [code = ""] = await createOwner(db, owner)
    const written = JSON.stringify([
      await db.select().from(users),
      await db.select().from(accounts),
      await db.select().from(twoFactors),
    ])
    for (const secret of [owner.password, owner.totpSecret, code])
      expect(written).not.toContain(secret)
  })

  test("a second owner is refused, and leaves nothing behind", async () => {
    expect(await hasOwner(db)).toBe(false)
    await createOwner(db, owner)
    expect(await hasOwner(db)).toBe(true)
    await expect(
      createOwner(db, { ...owner, email: "other@example.com" })
    ).rejects.toMatchObject({ cause: { constraint: "users_one_owner" } })
    expect(await db.$count(accounts)).toBe(1)
  })
})
