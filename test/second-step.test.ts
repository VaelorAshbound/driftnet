import { eq } from "drizzle-orm"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import {
  beforeAll,
  describe,
  expect,
  onTestFinished,
  test,
  vi,
} from "vite-plus/test"
import {
  rateLimits,
  sessions,
  twoFactors,
  verifications,
} from "#/modules/foundation/schema.ts"
import { actAsApp } from "#test/support/database.ts"
import { captureLogs } from "#test/support/logs.ts"
import {
  openBrowser,
  password,
  rightCode,
  useOwner,
  wrongCode,
} from "#test/support/sign-in.ts"

// What the security audit and the code review of DN-17 asked for: the second
// step under attack, and what reaches the database at all.
const owner = useOwner()
let db: PgliteDatabase
beforeAll(() => void ({ db } = owner))

/** So many browsers, from an address each, where the password was right. */
async function halfway(count: number) {
  const all = Array.from({ length: count }, (_, n) =>
    openBrowser(db, `198.51.100.${n + 1}`)
  )
  for (const { typePassword } of all) await typePassword()
  return all
}

/** Makes one kind of write to a table fail, for this test. */
async function breakWrites(what: "insert" | "delete", table: string) {
  await db.execute("reset role")
  await db.execute(
    "create function broken() returns trigger language plpgsql as $$ begin raise 'broken'; end $$"
  )
  await db.execute(
    `create trigger broken before ${what} on ${table} for each row execute function broken()`
  )
  await actAsApp()
  onTestFinished(async () => {
    await db.execute("reset role")
    await db.execute("drop function broken cascade")
    await actAsApp()
  })
}

describe("guessing codes", () => {
  test("ten wrong ones are ten, also when they come at the same moment", async () => {
    captureLogs()
    const [owners, ...guessing] = await halfway(6)
    await db.update(twoFactors).set({ failedVerificationCount: 8 })
    const answers = await Promise.all(
      guessing.map(({ typeCode }) => typeCode(wrongCode()))
    )
    // Two are looked at. Which two is chance: they overtake each other.
    const statuses = answers.map(({ status }) => status).sort((a, b) => a - b)
    // Then nobody gets in, not with the right code either.
    expect((await owners?.typeCode(rightCode()))?.status).toBe(429)
    expect(statuses).toEqual([401, 401, 429, 429, 429])
    expect(await db.$count(sessions)).toBe(0)
  })

  test("a try that can't be read lets nobody in, and is no fault of ours", async () => {
    captureLogs()
    const [browser] = await halfway(1)
    const answer = await browser?.send("/two-factor/verify-totp", {
      body: "{ not JSON",
    })
    expect(answer?.status).toBe(400)
    expect(await db.$count(sessions)).toBe(0)
  })

  test("the tenth locks the step for fifteen minutes", async () => {
    captureLogs()
    const [browser] = await halfway(1)
    await db.update(twoFactors).set({ failedVerificationCount: 9 })
    await browser?.typeCode(wrongCode())
    const [row] = await db.select().from(twoFactors)
    const minutes = (Number(row?.lockedUntil) - Date.now()) / 60_000
    expect(minutes).toBeGreaterThan(14.5)
    expect(minutes).toBeLessThanOrEqual(15)
  })

  test("locked, it says how long is left", async () => {
    captureLogs()
    const [browser] = await halfway(1)
    const lockedUntil = new Date(Date.now() + 90_000)
    await db.update(twoFactors).set({ lockedUntil })
    const locked = await browser?.typeCode()
    expect(locked?.status).toBe(429)
    const seconds = Number(locked?.headers.get("retry-after"))
    expect(seconds).toBeGreaterThan(80)
    expect(seconds).toBeLessThanOrEqual(90)
  })

  test("five a minute from one address are heard", async () => {
    captureLogs()
    const [browser] = await halfway(1)
    const statuses: unknown[] = []
    for (let n = 0; n < 6; n++)
      statuses.push((await browser?.typeCode(wrongCode()))?.status)
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429])
  })

  test("a code counts once: who saw it typed can't use it too", async () => {
    const logs = captureLogs()
    const [mine, theirs] = await halfway(2)
    const code = rightCode()
    expect((await mine?.typeCode(code))?.status).toBe(200)
    const again = await theirs?.typeCode(code)
    expect(again?.status).toBe(401)
    // Word for word what a wrong one gets.
    expect(await again?.json()).toEqual({
      code: "INVALID_CODE",
      message: "Invalid code",
    })
    expect(await db.$count(sessions)).toBe(1)
    logs.expectLogged("foundation.sign-in.code-reused")

    // Two minutes later nobody's app shows it any more, and it may come again.
    await db
      .update(verifications)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(verifications.value, "used"))
    expect((await theirs?.typeCode(code))?.status).toBe(200)
  })
})

test("a used code is refused for as long as it would work", async () => {
  captureLogs()
  vi.useFakeTimers({ toFake: ["Date"] })
  onTestFinished(() => void vi.useRealTimers())
  // It is taken from 30 seconds before its own 30 until 30 after them.
  const start = Math.ceil(Date.now() / 30_000) * 30_000
  vi.setSystemTime(start)
  const code = rightCode()
  vi.setSystemTime(start - 30_000)
  const [mine, theirs] = await halfway(2)
  expect((await mine?.typeCode(code))?.status).toBe(200)
  vi.setSystemTime(start + 59_000)
  expect((await theirs?.typeCode(code))?.status).toBe(401)
})

test("the library's log lines hold nothing a stranger sent", async () => {
  const logs = captureLogs()
  const { send } = openBrowser(db)
  await send("/sign-in/email", {
    headers: { origin: "https://elsewhere.example" },
    body: JSON.stringify({ email: "owner@example.com", password }),
  })
  logs.expectLogged("foundation.auth.library-error", {
    message: "Invalid origin",
  })
})

describe("the database isn't asked", () => {
  test.each([
    [
      "for a password without a token",
      "/sign-in/email",
      { "x-captcha-response": "" },
      400,
      { code: "MISSING_RESPONSE" },
    ],
    [
      "for a code without the password first",
      "/two-factor/verify-totp",
      {},
      401,
      { code: "INVALID_TWO_FACTOR_COOKIE" },
    ],
    [
      "for a backup code without it",
      "/two-factor/verify-backup-code",
      { cookie: "__Host-driftnet.two_factor=made-up.signature" },
      401,
      { code: "INVALID_TWO_FACTOR_COOKIE" },
    ],
    [
      "when nobody is signed in to sign out",
      "/sign-out",
      {},
      200,
      { success: true },
    ],
  ])("%s", async (_, path, headers, status, body) => {
    captureLogs()
    const response = await openBrowser(db).send(path, {
      headers,
      body: JSON.stringify({ email: "owner@example.com", password, code: "1" }),
    })
    expect(response.status).toBe(status)
    expect(await response.json()).toMatchObject(body)
    // Better Auth writes one before anything else.
    expect(await db.$count(rateLimits)).toBe(0)
  })

  test("for an address written in another way", async () => {
    const { send } = openBrowser(db)
    for (const path of ["/sign-in/%65mail", "/two-factor/%76erify-totp"]) {
      const response = await send(path, { body: "{}" })
      expect([path, response.status]).toEqual([path, 404])
      expect(await response.json()).toMatchObject({
        error: { code: "NOT_FOUND" },
      })
    }
    expect(await db.$count(rateLimits)).toBe(0)
  })
})

describe("a query that fails", () => {
  test("in the last step: nobody is let in, and it says which", async () => {
    const logs = captureLogs()
    const [browser] = await halfway(1)
    await breakWrites("insert", "sessions")
    await expect(browser?.typeCode()).rejects.toThrow(
      "query foundation.auth.create failed (P0001)"
    )
    logs.expectLogged("foundation.db.failed", { code: "P0001" })
  })

  test("where the library makes nothing of it, it is still logged", async () => {
    const logs = captureLogs()
    const [browser] = await halfway(1)
    await breakWrites("delete", "verifications")
    // PGlite says that the transaction came to nothing, pg just answers 401.
    await browser?.typeCode().catch(() => undefined)
    expect(await db.$count(sessions)).toBe(0)
    logs.expectLogged("foundation.db.failed", {
      query: "foundation.auth.consume-one",
      code: "P0001",
    })
  })
})
