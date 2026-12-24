import { describe, expect, test, vi } from "vite-plus/test"
import { type Fetch, turnstileCheck } from "./live-check.ts"

// DN-17: a made-up token tells the three states of the live app's Turnstile
// key apart. Without a real one nobody can sign in, or a program can guess.
const ORIGIN = new URL("https://app.example.com")
const answering = (status: number, body: object = {}) =>
  vi.fn<Fetch>(async () => Response.json(body, { status }))

describe("turnstileCheck", () => {
  test("a real key refuses it", async () => {
    const send = answering(403, { code: "VERIFICATION_FAILED" })
    expect(await turnstileCheck(send, ORIGIN)).toEqual({
      name: "Turnstile refuses a made-up token (only a real sign-in proves the key right)",
      ok: true,
    })
    const [url, init] = send.mock.calls[0] ?? []
    expect(url).toBe("https://app.example.com/api/auth/sign-in/email")
    expect(init).toMatchObject({
      method: "POST",
      headers: { origin: "https://app.example.com" },
    })
    // Nobody's account, and nothing that could sign in.
    expect(init?.body).toContain("stranger@example.com")
  })

  test.each([
    [401, "Turnstile lets anybody in: is TURNSTILE_SECRET_KEY the test key?"],
    [500, "no key, or the test key: set TURNSTILE_SECRET_KEY to the widget's"],
    [429, "too many tries from here: wait a minute"],
    [404, "status 404, want 403"],
    [403, "refused by something other than Turnstile"],
  ])("%i: %s", async (status, detail) => {
    expect(await turnstileCheck(answering(status), ORIGIN)).toMatchObject({
      ok: false,
      detail,
    })
  })

  test("no site key in the app: its widget can't let anybody in", async () => {
    const send = answering(403, { code: "VERIFICATION_FAILED" })
    expect(await turnstileCheck(send, ORIGIN, "")).toMatchObject({
      ok: false,
      detail: "no site key: fill in LIVE_SITE_KEY (src/lib/turnstile.ts)",
    })
  })

  test("a request that can't be made fails the check, not the run", async () => {
    const send: Fetch = () => Promise.reject(new Error("ECONNREFUSED"))
    expect(await turnstileCheck(send, ORIGIN)).toMatchObject({
      ok: false,
      detail: "request failed: ECONNREFUSED",
    })
  })
})
