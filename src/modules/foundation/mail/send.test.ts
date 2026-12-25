import { beforeEach, describe, expect, test, vi } from "vite-plus/test"
import { assertRedacted, captureLogs } from "#test/support/logs.ts"
import { MAILS } from "./messages.ts"
import { sendMail, type MailConfig } from "./send.ts"

const config: MailConfig = {
  apiKey: "not a key",
  from: "Driftnet <app@example.com>",
}
const to = "owner@example.com"
const link = "https://app.example.com/reset-password#a-token"
const mail = MAILS.resetPassword({ link })

const resend = vi.fn<(request: Request) => Promise<Response>>()
beforeEach(() => {
  resend.mockReset()
  resend.mockImplementation(async () => Response.json({ id: "mail-1" }))
  vi.stubGlobal("fetch", resend)
  return () => vi.unstubAllGlobals()
})
const refuse = (status: number, name: string) =>
  Response.json({ name, message: `not for ${to}` }, { status })

describe("sendMail", () => {
  test("gives Resend the mail, and logs its id but no address", async () => {
    const logs = captureLogs()
    expect(await sendMail(config, to, mail)).toBe(true)
    const [request] = resend.mock.calls[0] ?? []
    expect(request?.url).toBe("https://api.resend.com/emails")
    expect(request?.headers.get("authorization")).toBe("Bearer not a key")
    // Resend refuses a call without one.
    expect(request?.headers.get("user-agent")).toBe("driftnet")
    expect(request?.headers.get("idempotency-key")).toMatch(/^[\w-]{36}$/)
    expect(await request?.json()).toEqual({
      from: config.from,
      to: [to],
      subject: "Set a new password for Driftnet",
      html: expect.stringContaining(`href="${link}"`),
      text: expect.stringContaining(link),
    })
    logs.expectLogged("foundation.mail.sent", {
      level: "info",
      template: "reset-password",
      messageId: "mail-1",
    })
    assertRedacted(logs.lines)
    expect(JSON.stringify(logs.lines)).not.toContain("a-token")
  })

  test.each([
    ["no answer", () => Promise.reject(new Error("network"))],
    ["Resend is down", async () => refuse(503, "internal_server_error")],
    ["too many at once", async () => refuse(429, "rate_limit_exceeded")],
  ])("%s: once more, as the same mail", async (_, first) => {
    const logs = captureLogs()
    resend.mockImplementationOnce(first)
    expect(await sendMail(config, to, mail)).toBe(true)
    const keys = resend.mock.calls.map(([request]) =>
      request.headers.get("idempotency-key")
    )
    expect(keys).toHaveLength(2)
    expect(keys[0]).toBe(keys[1])
    logs.expectLogged("foundation.mail.sent")
  })

  test("down for longer: it says so, and never throws", async () => {
    const logs = captureLogs()
    resend.mockImplementation(async () => refuse(500, "application_error"))
    expect(await sendMail(config, to, mail)).toBe(false)
    expect(resend).toHaveBeenCalledTimes(2)
    logs.expectLogged("foundation.mail.failed", {
      level: "error",
      template: "reset-password",
      reason: "application_error",
      status: 500,
    })
  })

  test("a refusal isn't tried again, and its text isn't logged", async () => {
    const logs = captureLogs()
    resend.mockImplementation(async () => refuse(403, "validation_error"))
    expect(await sendMail(config, to, mail)).toBe(false)
    expect(resend).toHaveBeenCalledTimes(1)
    logs.expectLogged("foundation.mail.failed", { reason: "validation_error" })
    assertRedacted(logs.lines)
    expect(JSON.stringify(logs.lines)).not.toContain("not for")
  })

  test("an answer that isn't Resend's has failed", async () => {
    const logs = captureLogs()
    resend.mockImplementation(async () => new Response("<html>"))
    expect(await sendMail(config, to, mail)).toBe(false)
    logs.expectLogged("foundation.mail.failed", { reason: "unknown" })
  })

  test.each([{ ...config, apiKey: "" }, { ...config, from: undefined }, {}])(
    "not set up: nothing goes out, and the log says why",
    async (missing) => {
      const logs = captureLogs()
      expect(await sendMail(missing, to, mail)).toBe(false)
      expect(resend).not.toHaveBeenCalled()
      logs.expectLogged("foundation.mail.failed", { reason: "not-set-up" })
    }
  )

  test("one that can happen often goes out once an hour", async () => {
    captureLogs()
    vi.useFakeTimers({ now: new Date("2026-12-24T17:59:00Z") })
    await sendMail(config, to, MAILS.wrongCode())
    vi.setSystemTime(new Date("2026-12-24T18:00:00Z"))
    await sendMail(config, to, MAILS.wrongCode())
    vi.useRealTimers()
    expect(
      resend.mock.calls.map(([request]) =>
        request.headers.get("idempotency-key")
      )
    ).toEqual(["wrong-code/2026-12-24T17", "wrong-code/2026-12-24T18"])
  })

  test.each([
    "https://mail.example.com",
    "http://localhost.example.com",
    "http://localhost@example.com",
    "not a url",
  ])("only a test's own, on this machine: %s gets nothing", async (url) => {
    captureLogs()
    expect(await sendMail({ ...config, url }, to, mail)).toBe(true)
    expect(resend.mock.calls[0]?.[0].url).toBe("https://api.resend.com/emails")
  })

  test("a test's own Resend", async () => {
    captureLogs()
    await sendMail({ ...config, url: "http://localhost:4319" }, to, mail)
    expect(resend.mock.calls[0]?.[0].url).toBe("http://localhost:4319/emails")
  })
})
