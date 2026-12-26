import { eq, like, lt } from "drizzle-orm"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeAll, describe, expect, test } from "vite-plus/test"
import { z } from "zod"
import type {
  AuthDatabase,
  AuthQueries,
} from "#/modules/foundation/auth/adapter.ts"
import {
  askToChangeEmail,
  followEmailLink,
} from "#/modules/foundation/auth/change-email.ts"
import type { OwnerSession } from "#/modules/foundation/contract.ts"
import {
  rateLimits,
  sessions,
  users,
  verifications,
} from "#/modules/foundation/schema.ts"
import { captureLogs } from "#test/support/logs.ts"
import {
  email,
  mailer,
  mailWorks,
  openBrowser,
  ORIGIN,
  outbox,
  password,
  rightCode,
  useOwner,
} from "#test/support/sign-in.ts"

// DN-19, ADR 0010: another email, the old address first.
const MINUTE = 60_000
const newPassword = "a better horse battery"
const newEmail = "new@example.com"

const owner = useOwner()
let db: PgliteDatabase
beforeAll(() => void ({ db } = owner))

const forgetCodes = () =>
  db.delete(verifications).where(like(verifications.identifier, "totp-%"))

/** A transaction's own queries, for one that is to fail at some of them. */
const pick = (tx: AuthQueries): AuthQueries => ({
  insert: tx.insert.bind(tx),
  select: tx.select.bind(tx),
  update: tx.update.bind(tx),
  delete: tx.delete.bind(tx),
  $with: tx.$with,
  with: tx.with.bind(tx),
})

/** A browser with the owner signed in. */
async function signedIn() {
  const browser = openBrowser(db)
  await browser.typePassword()
  await forgetCodes()
  await browser.typeCode(rightCode())
  return browser
}
type Browser = ReturnType<typeof openBrowser>
/** The token in the last mail's link: behind the #, where no server sees it. */
function lastToken() {
  const url = new URL(outbox.at(-1)?.action?.link ?? "")
  expect(url.search).toBe("")
  return url.hash.slice(1)
}
const codeOf = async (response: Response) =>
  z.object({ code: z.string() }).parse(await response.json()).code
const jsonOf = async (response: Response) =>
  z.object({ json: z.unknown() }).parse(await response.json()).json
const errorOf = async (response: Response) =>
  z
    .object({ json: z.object({ code: z.string() }) })
    .parse(await response.json()).json.code
const timePasses = () =>
  db.update(verifications).set({ expiresAt: new Date(Date.now() - 1) })
const signedInLongAgo = () =>
  db.update(sessions).set({ createdAt: new Date(Date.now() - 16 * MINUTE) })

const askForLink = (browser: Browser, typed = email) =>
  browser.post("/request-password-reset", { email: typed })

describe("another email", () => {
  const ask = (browser: Browser, typed = newEmail) =>
    browser.call("account/changeEmail", { newEmail: typed })
  const follow = (token = lastToken(), browser = openBrowser(db)) =>
    browser.call("account/followEmailLink", { token })
  const waiting = async (browser: Browser) =>
    z
      .object({ emailChange: z.unknown() })
      .parse(await jsonOf(await browser.call("account/get"))).emailChange
  const emailNow = async () => (await db.select().from(users))[0]?.email

  test("the old address says yes, then the new one, and only then", async () => {
    const logs = captureLogs()
    const here = await signedIn()
    expect((await ask(here, "New@Example.com")).status).toBe(200)
    expect(await waiting(here)).toEqual({ newEmail, waitsFor: "old" })
    expect(outbox).toMatchObject([{ to: email, template: "approve-email" }])
    expect(outbox[0]?.action?.link).toMatch(
      new RegExp(`^${ORIGIN}/confirm-email#`)
    )
    const first = lastToken()

    // Wherever the mail is read: nobody is signed in there.
    expect(await jsonOf(await follow(first))).toEqual({ result: "sent-to-new" })
    expect(outbox[1]).toMatchObject({ to: newEmail, template: "confirm-email" })
    expect(await waiting(here)).toEqual({ newEmail, waitsFor: "new" })
    expect(await emailNow()).toBe(email)

    const second = lastToken()
    expect(await jsonOf(await follow(second))).toEqual({ result: "changed" })
    expect(await emailNow()).toBe(newEmail)
    expect(await waiting(here)).toBe(null)
    expect(outbox[2]).toMatchObject({ to: email, template: "email-changed" })
    logs.expectLogged("foundation.email.change-asked")
    logs.expectLogged("foundation.email.change-approved")
    logs.expectLogged("foundation.email.changed")

    for (const used of [first, second])
      expect(await jsonOf(await follow(used))).toEqual({ result: "expired" })
    expect(JSON.stringify(logs.lines)).not.toContain("@example.com")
    const kept = JSON.stringify(await db.select().from(verifications))
    expect(kept).not.toContain(second)
  })

  test("a link lasts an hour", async () => {
    captureLogs()
    const here = await signedIn()
    await ask(here)
    const [row] = await db
      .select()
      .from(verifications)
      .where(like(verifications.identifier, "change-email-%"))
    const minutes = ((row?.expiresAt.getTime() ?? 0) - Date.now()) / MINUTE
    expect(Math.round(minutes)).toBe(60)
    await timePasses()
    expect(await waiting(here)).toBe(null)
    expect(await jsonOf(await follow())).toEqual({ result: "expired" })
    expect(outbox).toHaveLength(1)
  })

  test("a new one, Cancel and a new password end the last", async () => {
    captureLogs()
    const here = await signedIn()
    const expired = { result: "expired" }
    await ask(here)
    const first = lastToken()
    await ask(here, "other@example.com")
    expect(await jsonOf(await follow(first))).toEqual(expired)

    const second = lastToken()
    await here.call("account/cancelEmailChange")
    expect(await waiting(here)).toBe(null)
    expect(await jsonOf(await follow(second))).toEqual(expired)

    await ask(here)
    const third = lastToken()
    await here.post("/change-password", {
      currentPassword: password,
      newPassword,
    })
    expect(await jsonOf(await follow(third))).toEqual(expired)
  })

  test("a reset link in the old inbox dies with the change", async () => {
    captureLogs()
    await askForLink(openBrowser(db))
    const token = lastToken()
    await ask(await signedIn())
    await follow()
    await follow()
    const late = await openBrowser(db).post("/reset-password", {
      token,
      newPassword,
    })
    expect(await codeOf(late)).toBe("INVALID_TOKEN")
  })

  test("the new inbox starts with no links counted", async () => {
    captureLogs()
    for (const last of [1, 2, 3])
      await askForLink(openBrowser(db, `203.0.113.${last}`))
    await ask(await signedIn())
    await follow()
    await follow()
    await askForLink(openBrowser(db), newEmail)
    expect(outbox.at(-1)).toMatchObject({
      to: newEmail,
      template: "reset-password",
    })
  })

  test("needs a sign-in of just now, and an address that is another", async () => {
    captureLogs()
    const here = await signedIn()
    expect(await errorOf(await ask(here, "Owner@Example.com"))).toBe(
      "VALIDATION_FAILED"
    )
    expect(await errorOf(await ask(here, "no address"))).toBe(
      "VALIDATION_FAILED"
    )
    await signedInLongAgo()
    expect(await errorOf(await ask(here))).toBe("SESSION_NOT_FRESH")
    expect(await errorOf(await ask(openBrowser(db)))).toBe("UNAUTHORIZED")
    expect(outbox).toEqual([])
  })

  test("a mail that didn't go out changes nothing", async () => {
    captureLogs()
    const here = await signedIn()
    mailWorks.now = false
    expect(await errorOf(await ask(here))).toBe("UPSTREAM_FAILED")
    expect(await waiting(here)).toBe(null)

    mailWorks.now = true
    await ask(here)
    mailWorks.now = false
    expect(await errorOf(await follow())).toBe("UPSTREAM_FAILED")
    // The same link works when mail does again.
    mailWorks.now = true
    expect(await jsonOf(await follow())).toEqual({ result: "sent-to-new" })
  })

  test("the database never holds a link's token, only its mark", async () => {
    captureLogs()
    const kept = async () =>
      JSON.stringify(await db.select().from(verifications))
    await ask(await signedIn())
    expect(await kept()).toContain("change-email-old-")
    expect(await kept()).not.toContain(lastToken())
    await follow()
    expect(await kept()).toContain("change-email-new-")
    expect(await kept()).not.toContain(lastToken())
  })

  test("five an hour, and Cancel doesn't start them over", async () => {
    captureLogs()
    const here = await signedIn()
    for (const _ of [1, 2, 3, 4, 5]) {
      expect((await ask(here)).status).toBe(200)
      await here.call("account/cancelEmailChange")
    }
    const refused = await ask(here)
    expect(refused.status).toBe(429)
    const seconds = z
      .object({ data: z.object({ retryAfterSeconds: z.int() }) })
      .parse(await jsonOf(refused)).data.retryAfterSeconds
    expect(seconds).toBeGreaterThan(3500)
    expect(seconds).toBeLessThanOrEqual(3600)
    expect(outbox).toHaveLength(5)

    // Better Auth deletes old counts by itself, here 58 minutes later.
    const later = Date.now() + 57 * MINUTE
    await db.delete(rateLimits).where(lt(rateLimits.lastRequest, later))
    expect((await ask(here)).status).toBe(429)

    await db
      .update(rateLimits)
      .set({ lastRequest: Date.now() - 1 })
      .where(eq(rateLimits.key, "email-change"))
    for (const _ of [1, 2, 3, 4, 5]) expect((await ask(here)).status).toBe(200)
    expect((await ask(here)).status).toBe(429)
  })

  test("what is taken back while a mail fails to go out stays so", async () => {
    captureLogs()
    const here = await signedIn()
    await ask(here)
    const token = lastToken()
    const post = {
      db,
      origin: ORIGIN,
      mailer: {
        later: () => undefined,
        async send() {
          await here.call("account/cancelEmailChange")
          return false
        },
      },
    }
    await expect(followEmailLink(post, token)).rejects.toThrow(
      "Another service failed."
    )
    expect(await waiting(here)).toBe(null)
    expect(await jsonOf(await follow(token))).toEqual({ result: "expired" })
  })

  test("a newer change isn't undone by the mail of an older one", async () => {
    captureLogs()
    const here = await signedIn()
    const [session] = await db.select().from(sessions)
    const post = {
      db,
      origin: ORIGIN,
      mailer: {
        later: () => undefined,
        async send() {
          await ask(here, "newer@example.com")
          return false
        },
      },
    }
    const owner = { ownerId: session?.userId } as OwnerSession
    await expect(askToChangeEmail(post, owner, newEmail)).rejects.toThrow(
      "Another service failed."
    )
    expect(await waiting(here)).toEqual({
      newEmail: "newer@example.com",
      waitsFor: "old",
    })
  })

  test("a change that fails halfway leaves the link and the email", async () => {
    captureLogs()
    await ask(await signedIn())
    await follow()
    const token = lastToken()
    const broken = {
      transaction: (work: (tx: AuthQueries) => Promise<unknown>) =>
        db.transaction((tx) =>
          work({
            ...pick(tx),
            update: () => {
              throw new Error("halfway")
            },
          })
        ),
    } as unknown as AuthDatabase
    const post = { db: broken, origin: ORIGIN, mailer }
    await expect(followEmailLink(post, token)).rejects.toThrow(
      "query foundation.email.change failed"
    )
    expect(await emailNow()).toBe(email)
    expect(await jsonOf(await follow(token))).toEqual({ result: "changed" })
  })

  test("a stranger may try a few links a minute, and none that can't be one", async () => {
    captureLogs()
    const browser = openBrowser(db)
    expect(await errorOf(await follow("short", browser))).toBe(
      "VALIDATION_FAILED"
    )
    browser.limiter.allows = false
    expect(await errorOf(await follow("a".repeat(64), browser))).toBe(
      "RATE_LIMITED"
    )
    // Counted by the address it came from.
    expect(new Set(browser.limiter.keys)).toEqual(new Set(["203.0.113.7"]))
  })
})
