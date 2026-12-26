import { tellNobody } from "#test/support/context.ts"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import {
  beforeAll,
  describe,
  expect,
  onTestFinished,
  test,
  vi,
} from "vite-plus/test"
import { z } from "zod"
import { TOKEN_HEADER } from "#/lib/turnstile.ts"
import { handleAuth } from "#/modules/foundation"
import {
  rateLimits,
  sessions,
  twoFactors,
  users,
} from "#/modules/foundation/schema.ts"
import { createAuthRoutes, type AskAuth } from "#/server/auth.ts"
import { actAsApp, asTableOwner } from "#test/support/database.ts"
import { captureLogs } from "#test/support/logs.ts"
import {
  ORIGIN,
  email,
  openBrowser,
  password,
  rightCode,
  useOwner,
  wrongCode,
} from "#test/support/sign-in.ts"

const owner = useOwner()
let db: PgliteDatabase
let backupCodes: string[]
beforeAll(() => void ({ db, backupCodes } = owner))
const browser = (ip?: string) => openBrowser(db, ip)

const RateLimitedAnswer = z.object({
  error: z.object({
    code: z.string(),
    data: z.object({ retryAfterSeconds: z.number() }),
  }),
})

describe("signing in", () => {
  test("takes the password and a code", async () => {
    const logs = captureLogs()
    const { typePassword, typeCode, jar } = browser()

    const first = await typePassword()
    expect(first.status).toBe(200)
    expect(await first.json()).toMatchObject({ twoFactorRedirect: true })
    expect(await db.$count(sessions)).toBe(0)
    logs.expectLogged("foundation.sign-in.password-accepted")

    expect((await typeCode()).status).toBe(200)
    expect(await db.select({ method: sessions.method }).from(sessions)).toEqual(
      [{ method: "password" }]
    )
    expect([...jar.keys()]).toContain("__Host-driftnet.session_token")
    logs.expectLogged("foundation.sign-in.succeeded", {
      method: "password",
      with: "totp",
    })
  })

  test("the cookie is out of reach of scripts and other sites", async () => {
    const { typePassword, typeCode } = browser()
    await typePassword()
    const [cookie = ""] = (await typeCode()).headers
      .getSetCookie()
      .filter((line) => line.includes("session_token="))
    expect(cookie).toMatch(/; HttpOnly/i)
    expect(cookie).toMatch(/; Secure/i)
    expect(cookie).toMatch(/; SameSite=Lax/i)
    // What a browser asks of a name with "__Host-".
    expect(cookie).toMatch(/^__Host-/)
    expect(cookie).toMatch(/; Path=\/(;|$)/i)
    expect(cookie).not.toMatch(/; Domain=/i)
  })

  test("takes a backup code in the app's place, once", async () => {
    const logs = captureLogs()
    const [code] = backupCodes
    const first = browser()
    await first.typePassword()
    const used = await first.post("/two-factor/verify-backup-code", { code })
    expect(used.status).toBe(200)
    logs.expectLogged("foundation.sign-in.succeeded", {
      method: "password",
      with: "backup-code",
    })

    const second = browser()
    await second.typePassword()
    const again = await second.post("/two-factor/verify-backup-code", { code })
    expect(again.status).toBe(401)
    logs.expectLogged("foundation.sign-in.failed", {
      reason: "invalid-backup-code",
    })
  })

  test("a trusted device needs only the password next time", async () => {
    const { typePassword, typeCode, post } = browser()
    await typePassword()
    await typeCode(rightCode(), { trustDevice: true })
    await post("/sign-out")
    expect(await db.$count(sessions)).toBe(0)

    const logs = captureLogs()
    expect(await (await typePassword()).json()).not.toHaveProperty(
      "twoFactorRedirect"
    )
    expect(await db.$count(sessions)).toBe(1)
    logs.expectLogged("foundation.sign-in.succeeded", {
      method: "password",
      with: "trusted-device",
    })
    // Another browser isn't trusted.
    expect(await (await browser().typePassword()).json()).toMatchObject({
      twoFactorRedirect: true,
    })
  })

  test("signing out ends the session", async () => {
    const { typePassword, typeCode, post, jar } = browser()
    await typePassword()
    await typeCode()
    const logs = captureLogs()
    expect((await post("/sign-out")).status).toBe(200)
    expect(await db.$count(sessions)).toBe(0)
    expect([...jar.keys()]).not.toContain("__Host-driftnet.session_token")
    logs.expectLogged("foundation.sign-out.completed")
  })
})

describe("staying out", () => {
  test("a wrong password and an unknown email get the same answer", async () => {
    const logs = captureLogs()
    const { typePassword, post } = browser()
    const wrong = await typePassword("wrong horse battery")
    const unknown = await post("/sign-in/email", {
      email: "stranger@example.com",
      password,
    })
    expect([wrong.status, unknown.status]).toEqual([401, 401])
    expect(await wrong.json()).toEqual(await unknown.json())
    logs.expectLogged("foundation.sign-in.failed", {
      method: "password",
      reason: "invalid-email-or-password",
    })
  })

  test("a wrong code is refused", async () => {
    const logs = captureLogs()
    const { typePassword, typeCode } = browser()
    await typePassword()
    expect((await typeCode(wrongCode())).status).toBe(401)
    expect(await db.$count(sessions)).toBe(0)
    logs.expectLogged("foundation.sign-in.failed", { reason: "invalid-code" })
  })

  test("a right code without the password first is refused", async () => {
    expect((await browser().typeCode()).status).toBe(401)
    expect(await db.$count(sessions)).toBe(0)
  })

  test("the password alone is never enough, even with the second step off", async () => {
    const logs = captureLogs()
    await asTableOwner(() => db.update(users).set({ twoFactorEnabled: false }))
    expect((await browser().typePassword()).status).toBe(401)
    expect(await db.$count(sessions)).toBe(0)
    logs.expectLogged("foundation.sign-in.refused", {
      reason: "no-second-step",
    })
  })

  test("ten wrong codes in all lock the second step for a while", async () => {
    await db.update(twoFactors).set({ failedVerificationCount: 9 })
    const { typePassword, typeCode } = browser()
    await typePassword()
    await typeCode(wrongCode())
    const locked = await typeCode()
    expect(locked.status).toBe(429)
    expect(await locked.json()).toMatchObject({
      error: { code: "RATE_LIMITED", data: { retryAfterSeconds: 900 } },
    })
    expect(await db.$count(sessions)).toBe(0)
  })
})

describe("the rate limit", () => {
  test("five wrong passwords in a minute, then RATE_LIMITED", async () => {
    const logs = captureLogs()
    const { typePassword } = browser()
    for (let n = 0; n < 5; n++)
      expect((await typePassword("wrong horse battery")).status).toBe(401)

    // Even the right one now: a guesser must not learn it was right.
    const limited = await typePassword()
    expect(limited.status).toBe(429)
    const { error } = RateLimitedAnswer.parse(await limited.json())
    expect(error).toMatchObject({ code: "RATE_LIMITED" })
    expect(error.data.retryAfterSeconds).toBeGreaterThan(50)
    expect(error.data.retryAfterSeconds).toBeLessThanOrEqual(60)
    expect(limited.headers.get("retry-after")).toBe(
      String(error.data.retryAfterSeconds)
    )
    logs.expectLogged("foundation.sign-in.rate-limited")

    // Someone else's address still can.
    expect((await browser("203.0.113.8").typePassword()).status).toBe(200)
  })

  test("codes have one too", async () => {
    const { typePassword, typeCode } = browser()
    await typePassword()
    const statuses: number[] = []
    for (let n = 0; n < 6; n++)
      statuses.push((await typeCode(wrongCode())).status)
    expect(statuses.at(-1)).toBe(429)
  })

  test("Cloudflare's own limit answers first, without a query", async () => {
    const logs = captureLogs()
    const asked = vi.fn<AskAuth>()
    const keys: string[] = []
    const limit = async ({ key }: { key: string }) => {
      keys.push(key)
      return { success: false }
    }
    const response = await createAuthRoutes(asked, tellNobody).request(
      "/sign-in/email",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "sec-fetch-site": "same-origin",
          "cf-connecting-ip": "203.0.113.7",
        },
        body: "{}",
      },
      { SIGN_IN_LIMITER: { limit } }
    )
    expect(response.status).toBe(429)
    expect(keys).toEqual(["203.0.113.7"])
    expect(asked).not.toHaveBeenCalled()
    logs.expectLogged("foundation.sign-in.rate-limited")
  })
})

test("Cloudflare's limit breaks once: the sign-in goes on", async () => {
  const logs = captureLogs()
  const asked = vi.fn<AskAuth>(async () => Response.json({ ok: true }))
  let tries = 0
  const limit = async () => {
    tries += 1
    if (tries === 1) throw new Error("internal error; reference = made-up")
    return { success: true }
  }
  const response = await createAuthRoutes(asked, tellNobody).request(
    "/passkey/generate-authenticate-options",
    { headers: { "sec-fetch-site": "same-origin" } },
    { SIGN_IN_LIMITER: { limit } }
  )
  expect(response.status).toBe(200)
  expect(asked).toHaveBeenCalledOnce()
  logs.expectLogged("foundation.rate-limit.failed")
})

test("an answer that isn't the library's own words is still reported", async () => {
  const logs = captureLogs()
  const response = await createAuthRoutes(
    async () => new Response("<h1>Bad gateway</h1>", { status: 502 }),
    tellNobody
  ).request(
    "/sign-in/email",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "sec-fetch-site": "same-origin",
        [TOKEN_HEADER]: "a token",
      },
      body: "{}",
    },
    { SIGN_IN_LIMITER: { limit: async () => ({ success: true }) } }
  )
  expect(response.status).toBe(502)
  logs.expectLogged("foundation.sign-in.failed", { reason: "unknown" })
})

describe("what is open", () => {
  test("sign-up is closed: 403", async () => {
    const logs = captureLogs()
    const response = await browser().post("/sign-up/email", {
      name: "Jordan Sample",
      email: "stranger@example.com",
      password,
    })
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({
      error: { code: "FORBIDDEN" },
    })
    expect(await db.$count(users)).toBe(1)
    logs.expectLogged("foundation.sign-up.refused")
  })

  test("the rest of the library isn't there, not even for the owner", async () => {
    const { send, typePassword, typeCode } = browser()
    await typePassword()
    await typeCode()
    for (const path of [
      "/get-session",
      "/list-sessions",
      "/update-user",
      "/change-email",
      "/verify-email",
      "/delete-user",
      "/sign-in/social",
      "/two-factor/enable",
      "/two-factor/disable",
      "/two-factor/get-totp-uri",
      "/two-factor/send-otp",
      "/ok",
      "/error",
      "",
    ])
      for (const init of [{ method: "GET" }, { body: "{}" }]) {
        const response = await send(path, init)
        expect([path, response.status]).toEqual([path, 404])
        expect(await response.json()).toMatchObject({
          error: { code: "NOT_FOUND" },
        })
      }
  })

  test.each([
    "/change-password",
    "/request-password-reset",
    "/reset-password",
    // Where the library's own link would lead, its token in the address.
    "/reset-password/a-token",
    "/verify-email?token=a-token",
    "/two-factor/generate-backup-codes",
  ])("no address does anything by being opened: %s", async (path) => {
    const { send, typePassword, typeCode } = browser()
    await typePassword()
    await typeCode()
    expect((await send(path, { method: "GET" })).status).toBe(404)
  })

  test.each([
    ["another site", { "sec-fetch-site": "cross-site" }, 403],
    ["a form", { "content-type": "application/x-www-form-urlencoded" }, 415],
  ])("nothing from %s", async (_, headers, status) => {
    const response = await browser().send("/sign-in/email", {
      headers,
      body: JSON.stringify({ email, password }),
    })
    expect(response.status).toBe(status)
    expect(await db.$count(rateLimits)).toBe(0)
  })

  test("nothing with another site's name on it, whatever the browser says", async () => {
    const logs = captureLogs()
    const response = await browser().send("/sign-in/email", {
      headers: { origin: "https://elsewhere.example" },
      body: JSON.stringify({ email, password }),
    })
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ code: "INVALID_ORIGIN" })
    logs.expectLogged("foundation.auth.library-error")
    logs.expectLogged("foundation.sign-in.failed", { reason: "invalid-origin" })
  })

  test("nothing long", async () => {
    const response = await browser().typePassword("x".repeat(20_000))
    expect(response.status).toBe(413)
  })
})

describe("what the logs hold", () => {
  test("no email, address, password or code, and nothing the library printed", async () => {
    // Everything on the console, not only the logger's own lines.
    const printed: unknown[] = []
    for (const method of ["log", "info", "warn", "error", "debug"] as const)
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        printed.push(...args)
      })
    onTestFinished(() => void vi.restoreAllMocks())
    const { typePassword, typeCode, post } = browser()
    await typePassword("wrong horse battery")
    await typePassword()
    await typeCode(wrongCode())
    await typeCode()
    await post("/sign-out")

    expect(printed).toContainEqual(
      expect.objectContaining({ event: "foundation.sign-in.succeeded" })
    )
    expect(printed.filter((value) => typeof value !== "object")).toEqual([])
    const text = JSON.stringify(printed)
    for (const secret of [
      email,
      password,
      "wrong horse",
      "203.0.113",
      "000000",
    ])
      expect(text).not.toContain(secret)
  })

  test("a database that fails is a 500 with its code, never the query", async () => {
    const logs = captureLogs()
    await db.execute("reset role")
    await db.execute("alter table rate_limits rename to gone")
    onTestFinished(async () => {
      await db.execute("alter table gone rename to rate_limits")
      await actAsApp()
    })
    await expect(browser().typePassword()).rejects.toThrow(
      "query foundation.auth.find-many failed (42P01)"
    )
    logs.expectLogged("foundation.db.failed", {
      query: "foundation.auth.find-many",
      code: "42P01",
    })
  })

  test("without its secret nobody gets in, and it says so", async () => {
    const request = new Request(`${ORIGIN}/api/auth/sign-in/email`)
    for (const secret of [undefined, "", "short"])
      await expect(handleAuth({ db, secret }, request)).rejects.toThrow(
        "BETTER_AUTH_SECRET"
      )
  })
})
