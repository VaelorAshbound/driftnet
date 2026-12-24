import { describe, expect, test } from "vite-plus/test"
import { TEST_SECRET_KEY, TOKEN_HEADER } from "#/lib/turnstile.ts"
import { handleAuth } from "#/modules/foundation"
import { captureLogs } from "#test/support/logs.ts"
import {
  authSecret,
  openBrowser,
  password,
  siteverify,
  useOwner,
} from "#test/support/sign-in.ts"

// DN-17: a program that guesses passwords has to get past Turnstile for each
// guess. Cloudflare's side is played here; e2e/auth.spec.ts asks the real one.
const owner = useOwner()
const REAL_KEY = "a real secret key"
const page = (key: string | undefined = REAL_KEY) =>
  openBrowser(owner.db, undefined, key)

const verdict = (body: object, status = 200) =>
  siteverify.mockImplementation(() => Response.json(body, { status }))
const GOOD = {
  success: true,
  action: "sign-in",
  hostname: "app.example.com",
}

describe("Turnstile at the password step", () => {
  test("lets a good token through, and asks with our key, the token and the address", async () => {
    verdict(GOOD)
    const answer = await page().typePassword()
    expect(answer.status).toBe(200)
    const [url, init] = siteverify.mock.lastCall ?? []
    expect(String(url)).toBe(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify"
    )
    expect(JSON.parse(init?.body ?? "")).toEqual({
      secret: REAL_KEY,
      response: "a token",
      remoteip: "203.0.113.7",
    })
  })

  test.each([
    ["one Cloudflare refuses", { success: false, "error-codes": ["x"] }],
    ["one made for something else", { ...GOOD, action: "contact" }],
    ["one from another site", { ...GOOD, hostname: "example.net" }],
    ["one without a site", { ...GOOD, hostname: undefined }],
  ])("refuses %s, right password or not", async (_, body) => {
    verdict(body)
    const logs = captureLogs()
    const { typePassword, jar } = page()
    expect((await typePassword()).status).toBe(403)
    expect([...jar.keys()]).toEqual([])
    logs.expectLogged("foundation.sign-in.failed", {
      method: "password",
      reason: "verification-failed",
    })
  })

  test("refuses a password without a token, and doesn't ask", async () => {
    const logs = captureLogs()
    const answer = await page().send("/sign-in/email", {
      headers: { [TOKEN_HEADER]: "" },
      body: JSON.stringify({ email: "owner@example.com", password }),
    })
    expect(answer.status).toBe(400)
    expect(siteverify).not.toHaveBeenCalled()
    logs.expectLogged("foundation.sign-in.failed", {
      reason: "missing-response",
    })
  })

  test("lets nobody in when Cloudflare can't say", async () => {
    verdict({}, 503)
    const logs = captureLogs()
    expect((await page().typePassword()).status).toBe(500)
    logs.expectLogged("foundation.auth.library-error", {
      message: "CAPTCHA service unavailable",
    })
  })

  test("lets nobody in without a key", async () => {
    const logs = captureLogs()
    expect((await page("").typePassword()).status).toBe(500)
    expect(siteverify).not.toHaveBeenCalled()
    logs.expectLogged("foundation.auth.library-error", {
      message: "Missing secret key",
    })
  })

  test("the code after it needs no token of its own", async () => {
    verdict(GOOD)
    const { typePassword, typeCode } = page()
    await typePassword()
    expect((await typeCode()).status).toBe(200)
    expect(siteverify).toHaveBeenCalledTimes(1)
  })
})

// It says yes to anybody. The dot at the end is the same address.
test.each(["https://app.runtimedrift.dev", "https://app.runtimedrift.dev."])(
  "the published test key doesn't work on the live app: %s",
  async (live) => {
    const logs = captureLogs()
    const response = await handleAuth(
      { db: owner.db, secret: authSecret, turnstileSecret: TEST_SECRET_KEY },
      new Request(`${live}/api/auth/sign-in/email`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: live,
          [TOKEN_HEADER]: "a token",
        },
        body: JSON.stringify({ email: "owner@example.com", password }),
      })
    )
    expect(response.status).toBe(500)
    expect(siteverify).not.toHaveBeenCalled()
    logs.expectLogged("foundation.auth.library-error", {
      message: "Missing secret key",
    })
  }
)
