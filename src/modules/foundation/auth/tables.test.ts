import { getAuthTables } from "better-auth/db"
import { twoFactor } from "better-auth/plugins/two-factor"
import { getTableColumns, sql } from "drizzle-orm"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { isId } from "#/lib/ids"
import { freshDatabase } from "#test/support/database.ts"
import {
  accounts,
  rateLimits,
  sessions,
  twoFactors,
  users,
  verifications,
} from "../schema.ts"

// Better Auth's own list, so an update of it that wants another table or
// column fails here and not at the first sign-in.
const wanted = getAuthTables({
  rateLimit: { storage: "database" },
  session: { additionalFields: { method: { type: "string" } } },
  plugins: [twoFactor()],
})
const ours = {
  user: users,
  session: sessions,
  account: accounts,
  verification: verifications,
  twoFactor: twoFactors,
  rateLimit: rateLimits,
}

describe("the sign-in tables", () => {
  test("are the ones Better Auth uses", () => {
    expect(Object.keys(ours)).toEqual(Object.keys(wanted))
  })

  test.each(Object.entries(ours))(
    "%s has the columns Better Auth uses",
    (model, table) => {
      const { id, ...columns } = getTableColumns(table)
      const fields = Object.entries(wanted[model]?.fields ?? {})
      expect(
        Object.entries(columns).map(([name, column]) => [name, column.dataType])
      ).toEqual(fields.map(([name, field]) => [name, field.type]))
      // Better Auth leaves the id to the database.
      expect(id.hasDefault).toBe(true)
    }
  )
})

describe("in the database", () => {
  let db: PgliteDatabase
  beforeEach(async () => {
    db = await freshDatabase()
  })

  const owner = { name: "Jordan Sample", email: "owner@example.com" }
  async function addOwner() {
    const [user] = await db.insert(users).values(owner).returning()
    if (!user) throw new Error("no owner")
    return user
  }
  const inAnHour = () => new Date(Date.now() + 3_600_000)

  test("the owner gets an id that carries its time, and no second factor yet", async () => {
    const user = await addOwner()
    expect(isId(user.id)).toBe(true)
    expect(user).toMatchObject({
      emailVerified: false,
      twoFactorEnabled: false,
    })
  })

  test("there is one owner: a second account is refused", async () => {
    await addOwner()
    await expect(
      db.insert(users).values({ name: "Someone", email: "other@example.com" })
    ).rejects.toMatchObject({
      cause: { code: "23505", constraint: "users_one_owner" },
    })
  })

  test("a session says how the owner signed in", async () => {
    const { id: userId } = await addOwner()
    const add = (method: string) =>
      db.execute(
        sql`insert into sessions (user_id, token, method, expires_at)
          values (${userId}, ${method}, ${method}, ${inAnHour().toISOString()})`
      )
    await add("password")
    await add("passkey")
    await expect(add("sms")).rejects.toMatchObject({
      cause: { code: "23514", constraint: "sessions_method" },
    })
  })

  test("the owner has one authenticator", async () => {
    const { id: userId } = await addOwner()
    const secret = { userId, secret: "s", backupCodes: "b" }
    await db.insert(twoFactors).values(secret)
    await expect(db.insert(twoFactors).values(secret)).rejects.toMatchObject({
      cause: { code: "23505" },
    })
    // Not proven yet: Better Auth sets this after the first right code.
    expect(await db.select().from(twoFactors)).toMatchObject([
      { verified: false, failedVerificationCount: 0, lockedUntil: null },
    ])
  })

  test("without the owner, nothing of theirs is left", async () => {
    const { id: userId } = await addOwner()
    await db.insert(sessions).values({
      userId,
      token: "t",
      method: "password",
      expiresAt: inAnHour(),
    })
    await db
      .insert(accounts)
      .values({ userId, accountId: userId, providerId: "credential" })
    await db
      .insert(twoFactors)
      .values({ userId, secret: "s", backupCodes: "b" })
    await db.delete(users)
    for (const table of [sessions, accounts, twoFactors])
      expect(await db.$count(table)).toBe(0)
  })
})
