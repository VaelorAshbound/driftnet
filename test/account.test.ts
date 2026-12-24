import { like, lt, notLike } from "drizzle-orm"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeAll, describe, expect, test, vi } from "vite-plus/test"
import { z } from "zod"
import { TEST_SECRET_KEY, TOKEN_HEADER } from "#/lib/turnstile.ts"
import { handleAuth } from "#/modules/foundation"
import { withNewPassword } from "#/modules/foundation/auth/password.ts"
import {
  accounts,
  rateLimits,
  verifications,
} from "#/modules/foundation/schema.ts"
import { captureLogs } from "#test/support/logs.ts"
import {
  authSecret,
  email,
  mailWorks,
  openBrowser,
  ORIGIN,
  outbox,
  password,
  rightCode,
  siteverify,
  useOwner,
} from "#test/support/sign-in.ts"

// DN-19: a forgotten password, and a new one.
const MINUTE = 60_000
const newPassword = "a better horse battery"

const owner = useOwner()
let db: PgliteDatabase
beforeAll(() => void ({ db } = owner))

const forgetCodes = () =>
  db.delete(verifications).where(like(verifications.identifier, "totp-%"))

/** A browser with the owner signed in. */
async function signedIn(typed = password, trustDevice = false) {
  const browser = openBrowser(db)
  await browser.typePassword(typed)
  await forgetCodes()
  await browser.typeCode(rightCode(), { trustDevice })
  return browser
}
type Browser = ReturnType<typeof openBrowser>
const isIn = async (browser: Browser) =>
  (await browser.call("session/current")).status === 200

const told = () => outbox.map(({ template }) => template)
/** The token in the last mail's link: behind the #, where no server sees it. */
function lastToken() {
  const url = new URL(outbox.at(-1)?.action?.link ?? "")
  expect(url.search).toBe("")
  return url.hash.slice(1)
}
const codeOf = async (response: Response) =>
  z.object({ code: z.string() }).parse(await response.json()).code
async function timePasses() {
  await db.update(verifications).set({ expiresAt: new Date(Date.now() - 1) })
  await db
    .update(rateLimits)
    .set({ lastRequest: Date.now() - 1 })
    .where(notLike(rateLimits.key, "%|%"))
}
/** What Better Auth deletes by itself, when it runs this much later. */
const cleanUp = (minutes: number) =>
  db
    .delete(rateLimits)
    .where(lt(rateLimits.lastRequest, Date.now() + (minutes - 1) * MINUTE))

const askForLink = (browser: Browser, typed = email) =>
  browser.post("/request-password-reset", { email: typed })

describe("a forgotten password", () => {
  test("the link makes a new one, once, and ends every sign-in and trust", async () => {
    const logs = captureLogs()
    const old = await signedIn(password, true)
    const stranger = openBrowser(db)
    expect((await askForLink(stranger)).status).toBe(200)
    expect(outbox).toMatchObject([{ to: email, template: "reset-password" }])
    expect(outbox[0]?.action?.link).toMatch(
      new RegExp(`^${ORIGIN}/reset-password#`)
    )
    const token = lastToken()

    const reset = () => stranger.post("/reset-password", { token, newPassword })
    expect((await reset()).status).toBe(200)
    // Not signed in by it: the link alone isn't both steps.
    expect(await isIn(stranger)).toBe(false)
    expect(await isIn(old)).toBe(false)
    expect(
      await db.$count(
        verifications,
        like(verifications.identifier, "trust-device-%")
      )
    ).toBe(0)
    logs.expectLogged("foundation.password.reset")
    expect(told()).toEqual(["reset-password", "password-changed"])

    const again = await reset()
    expect(again.status).toBe(400)
    expect(await codeOf(again)).toBe("INVALID_TOKEN")
    logs.expectLogged("foundation.password.refused", {
      wanted: "reset",
      reason: "invalid-token",
    })
    expect((await stranger.typePassword()).status).toBe(401)
    expect(await isIn(await signedIn(newPassword))).toBe(true)
    expect(JSON.stringify(logs.lines)).not.toContain(token)
  })

  test("a stranger can't tell whether it is the owner's email", async () => {
    captureLogs()
    const browser = openBrowser(db)
    const right = await askForLink(browser)
    const wrong = await askForLink(browser, "stranger@example.com")
    expect(wrong.status).toBe(right.status)
    expect(await wrong.json()).toEqual(await right.json())
    expect(outbox).toHaveLength(1)
  })

  test("asks Turnstile first, like the password", async () => {
    captureLogs()
    siteverify.mockImplementation(() => Response.json({ success: false }))
    expect((await askForLink(openBrowser(db))).status).toBe(403)
    expect(outbox).toEqual([])
  })

  test("three links an hour, however many addresses ask", async () => {
    const logs = captureLogs()
    for (const last of [1, 2, 3, 4, 5])
      expect(
        (await askForLink(openBrowser(db, `203.0.113.${last}`))).status
      ).toBe(200)
    expect(outbox).toHaveLength(3)
    logs.expectLogged("foundation.mail.held-back")
  })

  test("an hour later there may be more, and half sign-ins are no links", async () => {
    captureLogs()
    const ask = (last: number) =>
      askForLink(openBrowser(db, `203.0.113.${last}`))
    for (const last of [1, 2, 3])
      await openBrowser(db, `203.0.113.${last}`).typePassword()
    for (const last of [4, 5, 6]) await ask(last)
    expect(outbox).toHaveLength(3)
    await timePasses()
    await ask(7)
    expect(outbox).toHaveLength(4)
  })

  test("a trusted device is no waiting link", async () => {
    for (const _ of [1, 2, 3]) await signedIn(password, true)
    await askForLink(openBrowser(db, "203.0.113.1"))
    expect(outbox).toHaveLength(1)
  })

  test("nobody can keep the owner waiting: a link held back isn't kept", async () => {
    const logs = captureLogs()
    const ask = (last: number) =>
      askForLink(openBrowser(db, `203.0.113.${last}`))
    for (const last of [1, 2, 3, 4, 5]) await ask(last)
    logs.expectLogged("foundation.mail.held-back")
    expect(outbox).toHaveLength(3)
    expect(await db.$count(verifications)).toBe(3)
  })

  test("and not by asking all at once", async () => {
    captureLogs()
    await Promise.all(
      [1, 2, 3, 4, 5, 6, 7, 8].map((last) =>
        askForLink(openBrowser(db, `203.0.113.${last}`))
      )
    )
    expect(outbox.length).toBeLessThanOrEqual(3)
    expect(await db.$count(verifications)).toBe(outbox.length)
  })

  test("three an hour, also after the clean-up, and only the owner's count", async () => {
    captureLogs()
    const ask = (last: number, typed = email) =>
      askForLink(openBrowser(db, `203.0.113.${last}`), typed)
    for (const last of [1, 2, 3]) await ask(last, "stranger@example.com")
    for (const last of [4, 5, 6]) await ask(last)
    expect(outbox).toHaveLength(3)
    await cleanUp(58)
    await ask(7)
    expect(outbox).toHaveLength(3)
    await timePasses()
    for (const last of [8, 9, 10, 11]) await ask(last)
    expect(outbox).toHaveLength(6)
  })

  test("a mail that didn't go out isn't counted", async () => {
    captureLogs()
    const ask = (last: number) =>
      askForLink(openBrowser(db, `203.0.113.${last}`))
    mailWorks.now = false
    for (const last of [1, 2, 3]) await ask(last)
    mailWorks.now = true
    for (const last of [4, 5, 6, 7]) await ask(last)
    expect(outbox).toHaveLength(3)
  })

  test("a made-up link takes nobody's turn", async () => {
    captureLogs()
    const transaction = vi.spyOn(db, "transaction")
    const browser = openBrowser(db)
    const made = await browser.post("/reset-password", {
      token: "made-up",
      newPassword,
    })
    expect([made.status, await codeOf(made)]).toEqual([400, "INVALID_TOKEN"])
    // Better Auth would take one from the address too.
    const inAddress = await browser.post("/reset-password?token=made-up", {
      newPassword,
    })
    expect(await codeOf(inAddress)).toBe("VALIDATION_ERROR")
    expect(transaction).not.toHaveBeenCalled()
    transaction.mockRestore()
  })

  test("a new password starts the hour over", async () => {
    captureLogs()
    for (const last of [1, 2, 3])
      await askForLink(openBrowser(db, `203.0.113.${last}`))
    const token = lastToken()
    const here = openBrowser(db)
    await here.post("/reset-password", { token, newPassword })
    await askForLink(here)
    expect(outbox.at(-1)).toMatchObject({ template: "reset-password" })
  })

  test("a stranger whom Turnstile still looks at stops nobody", async () => {
    captureLogs()
    const here = await signedIn()
    let say: (answer: Response) => void = () => {}
    siteverify.mockImplementationOnce(
      () => new Promise<Response>((resolve) => (say = resolve))
    )
    const waiting = askForLink(openBrowser(db, "203.0.113.1"))
    await vi.waitFor(() => expect(siteverify).toHaveBeenCalled())
    const saved = await here.post("/change-password", {
      currentPassword: password,
      newPassword,
    })
    expect(saved.status).toBe(200)
    say(Response.json({ success: false }))
    expect((await waiting).status).toBe(403)
  })

  test("ends a sign-in that waits for its code, and every other link", async () => {
    captureLogs()
    const thief = openBrowser(db, "203.0.113.1")
    await thief.typePassword()
    await askForLink(openBrowser(db))
    const first = lastToken()
    await askForLink(openBrowser(db))
    const here = openBrowser(db)
    const set = (token: string) =>
      here.post("/reset-password", { token, newPassword })
    expect((await set(lastToken())).status).toBe(200)
    expect((await thief.typeCode()).status).toBe(401)
    expect(await codeOf(await set(first))).toBe("INVALID_TOKEN")
  })

  test("a link lasts an hour, and the fifth try a minute is the last", async () => {
    captureLogs()
    const here = openBrowser(db)
    await askForLink(here)
    const [row] = await db.select().from(verifications)
    const minutes = (Number(row?.expiresAt) - Date.now()) / MINUTE
    expect(minutes).toBeGreaterThan(59)
    expect(minutes).toBeLessThanOrEqual(60)
    for (const _ of [2, 3, 4, 5])
      expect((await askForLink(here)).status).toBe(200)
    expect((await askForLink(here)).status).toBe(429)
  })

  test("doesn't wait for the mail: that would tell the owner's address", async () => {
    let arrived = false
    let arrive: (sent: boolean) => void = () => {}
    const mail = new Promise<boolean>((resolve) => (arrive = resolve))
    const later: Promise<unknown>[] = []
    const response = await handleAuth(
      {
        db,
        secret: authSecret,
        turnstileSecret: TEST_SECRET_KEY,
        mailer: {
          send: () => mail.finally(() => (arrived = true)),
          later: (work) => void later.push(work),
        },
      },
      new Request(`${ORIGIN}/api/auth/request-password-reset`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "cf-connecting-ip": "203.0.113.7",
          origin: ORIGIN,
          [TOKEN_HEADER]: "a token",
        },
        body: JSON.stringify({ email }),
      })
    )
    expect([response.status, arrived]).toEqual([200, false])
    arrive(true)
    await Promise.all(later)
    expect(arrived).toBe(true)
  })

  test("an old link and a short password are refused, and end nothing", async () => {
    captureLogs()
    const old = await signedIn()
    const browser = openBrowser(db)
    await askForLink(browser)
    const token = lastToken()
    const short = await browser.post("/reset-password", {
      token,
      newPassword: "eleven char",
    })
    expect(await codeOf(short)).toBe("PASSWORD_TOO_SHORT")
    await timePasses()
    const late = await browser.post("/reset-password", { token, newPassword })
    expect(await codeOf(late)).toBe("INVALID_TOKEN")
    expect(await isIn(old)).toBe(true)
    expect(told()).toEqual(["reset-password"])
  })

  test("what the database keeps opens nothing", async () => {
    captureLogs()
    await askForLink(openBrowser(db))
    const rows = await db.select().from(verifications)
    expect(JSON.stringify(rows)).not.toContain(lastToken())
  })
})

describe("changing the password", () => {
  const change = (browser: Browser, more = {}) =>
    browser.post("/change-password", {
      currentPassword: password,
      newPassword,
      ...more,
    })

  test("signs the other devices out when asked to, not this one", async () => {
    const logs = captureLogs()
    const other = await signedIn()
    const here = await signedIn()
    expect((await change(here, { signOutOthers: true })).status).toBe(200)
    expect([await isIn(here), await isIn(other)]).toEqual([true, false])
    logs.expectLogged("foundation.password.changed")
    logs.expectLogged("foundation.session.revoked", { count: 1 })
    expect(outbox).toMatchObject([{ to: email, template: "password-changed" }])
  })

  test("leaves them when not", async () => {
    captureLogs()
    const other = await signedIn()
    expect((await change(await signedIn())).status).toBe(200)
    expect(await isIn(other)).toBe(true)
  })

  test("ends waiting links, and leaves the devices' trust", async () => {
    captureLogs()
    await signedIn(password, true)
    await askForLink(openBrowser(db))
    const token = lastToken()
    const here = await signedIn()
    await here.post("/change-password", {
      currentPassword: password,
      newPassword,
    })
    const kept = await db
      .select({ identifier: verifications.identifier })
      .from(verifications)
      .where(like(verifications.identifier, "trust-device-%"))
    expect(kept).toHaveLength(1)
    const late = await here.post("/reset-password", { token, newPassword })
    expect(await codeOf(late)).toBe("INVALID_TOKEN")
  })

  test("takes only what our page sends: the library's own way of signing others out is refused", async () => {
    const logs = captureLogs()
    const here = await signedIn()
    const response = await here.post("/change-password", {
      currentPassword: password,
      newPassword,
      revokeOtherSessions: true,
    })
    expect(response.status).toBe(400)
    logs.expectLogged("foundation.password.refused")
    expect((await openBrowser(db).typePassword()).status).toBe(200)
    expect(await isIn(here)).toBe(true)
  })

  test("all of it or nothing, also when the library answers 500", async () => {
    const before = await db.select().from(accounts)
    const change = (status: number) =>
      withNewPassword(
        db,
        async (tx) => {
          await tx.update(accounts).set({ password: "another" })
          return new Response(null, { status })
        },
        async () => {
          throw new Error("halfway")
        }
      )
    expect((await change(500)).status).toBe(500)
    expect(await db.select().from(accounts)).toEqual(before)
    await expect(change(200)).rejects.toThrow("halfway")
    expect(await db.select().from(accounts)).toEqual(before)
  })

  test("five guesses a minute", async () => {
    captureLogs()
    const here = await signedIn()
    const guess = async () =>
      (
        await here.post("/change-password", {
          currentPassword: "a wrong guess",
          newPassword,
        })
      ).status
    for (const _ of [1, 2, 3, 4, 5]) expect(await guess()).toBe(400)
    expect(await guess()).toBe(429)
  })

  test("needs the current one, and to be signed in", async () => {
    const logs = captureLogs()
    const other = await signedIn()
    const here = await signedIn()
    const wrong = await change(here, {
      currentPassword: "not the password",
      signOutOthers: true,
    })
    expect(await codeOf(wrong)).toBe("INVALID_PASSWORD")
    logs.expectLogged("foundation.password.refused", {
      wanted: "changed",
      reason: "invalid-password",
    })
    expect(await isIn(other)).toBe(true)
    expect((await change(openBrowser(db))).status).toBe(401)
    expect(outbox).toEqual([])
  })
})

test("what isn't JSON is refused before anything is asked", async () => {
  captureLogs()
  const browser = await signedIn()
  for (const path of ["/reset-password", "/change-password"]) {
    const answer = await browser.send(path, { body: "{" })
    expect([answer.status, await codeOf(answer)]).toEqual([
      400,
      "VALIDATION_ERROR",
    ])
  }
})
