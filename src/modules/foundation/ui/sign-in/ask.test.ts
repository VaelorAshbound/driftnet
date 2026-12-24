import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { TOKEN_HEADER } from "#/lib/turnstile.ts"
import {
  email,
  openBrowser,
  password,
  rightCode,
  siteverify,
  useOwner,
  wrongCode,
} from "#test/support/sign-in.ts"
import { rateLimits } from "../../schema.ts"
import type { Send } from "../auth-call.ts"
import { ask } from "./ask.ts"

// DN-17: what the sign-in screen makes of the server's answers. The first
// half asks our real server, so a changed answer fails here.
const owner = useOwner()

function screen() {
  const { send } = openBrowser(owner.db)
  const sendTo: Send = (url, { headers, body }) =>
    send(url.replace("/api/auth", ""), {
      body,
      // The test's browser has a token of its own.
      headers: { [TOKEN_HEADER]: "", ...headers },
    })
  return {
    typePassword: (typed = password, token = "a token", as = email) =>
      ask("password", { email: as, password: typed }, token, sendTo),
    typeCode: (code = rightCode(), trustDevice = false) =>
      ask("code", { code, trustDevice }, undefined, sendTo),
    askForLink: (as = email) => ask("forgot", { email: as }, "a token", sendTo),
    typeBackup: (code: string) => ask("backup", { code }, undefined, sendTo),
  }
}

describe("our server's answers", () => {
  test("password, then code", async () => {
    const { typePassword, typeCode } = screen()
    expect(await typePassword()).toEqual({ kind: "code" })
    expect(await typeCode()).toEqual({ kind: "done" })
  })

  test("a reset link, and the same for somebody else's email", async () => {
    const { askForLink } = screen()
    expect(await askForLink()).toEqual({ kind: "sent" })
    expect(await askForLink("stranger@example.com")).toEqual({ kind: "sent" })
  })

  test("a wrong password, a wrong code, then a backup code", async () => {
    const { typePassword, typeCode, typeBackup } = screen()
    expect(await typePassword("not the password")).toEqual({ kind: "wrong" })
    await typePassword()
    expect(await typeCode(wrongCode())).toEqual({ kind: "wrong" })
    expect(await typeBackup("nope")).toEqual({ kind: "wrong" })
    expect(await typeBackup(owner.backupCodes[0] ?? "")).toEqual({
      kind: "done",
    })
  })

  test("a trusted device needs no code the next time", async () => {
    const { typePassword, typeCode } = screen()
    await typePassword()
    await typeCode(rightCode(), true)
    expect(await typePassword()).toEqual({ kind: "done" })
  })

  test("a code without its password step: start again", async () => {
    expect(await screen().typeCode()).toEqual({ kind: "expired" })
  })

  test("five wrong codes use up the password step: start again", async () => {
    const { typePassword, typeCode } = screen()
    await typePassword()
    for (let i = 0; i < 5; i++) await typeCode(wrongCode())
    // A minute later: more than five in one are not even looked at.
    await owner.db.delete(rateLimits)
    expect(await typeCode()).toEqual({ kind: "used-up" })
    await typePassword()
    expect(await typeCode()).toEqual({ kind: "done" })
  })

  test("what isn't an email is as wrong as any other", async () => {
    const answer = await screen().typePassword(password, "a token", "owner")
    expect(answer).toEqual({ kind: "wrong" })
  })

  test("the sixth try in a minute waits, for as long as the server says", async () => {
    const { typePassword } = screen()
    for (let i = 0; i < 5; i++) await typePassword("not the password")
    const answer = await typePassword()
    expect(answer).toEqual({ kind: "limited", seconds: expect.any(Number) })
    const { seconds } = answer.kind === "limited" ? answer : { seconds: 0 }
    expect(seconds).toBeGreaterThan(0)
    expect(seconds).toBeLessThanOrEqual(60)
  })

  test("a token Cloudflare refuses, and none at all", async () => {
    siteverify.mockImplementation(() => Response.json({ success: false }))
    const { typePassword } = screen()
    expect(await typePassword()).toEqual({ kind: "not-human" })
    expect(await typePassword(password, "")).toEqual({ kind: "not-human" })
  })
})

describe("what it sends", () => {
  test("JSON to the step's own address, with the token only when there is one", async () => {
    const send = vi
      .fn<Send>()
      .mockImplementation(async () => Response.json({ user: {} }))
    await ask("password", { email, password }, "the token", send)
    await ask("code", { code: "204816", trustDevice: true }, undefined, send)
    await ask("backup", { code: "abcde-12345" }, undefined, send)
    expect(send.mock.calls).toEqual([
      [
        "/api/auth/sign-in/email",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-captcha-response": "the token",
          },
          body: JSON.stringify({ email, password }),
        },
      ],
      [
        "/api/auth/two-factor/verify-totp",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: '{"code":"204816","trustDevice":true}',
        },
      ],
      [
        "/api/auth/two-factor/verify-backup-code",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: '{"code":"abcde-12345"}',
        },
      ],
    ])
  })
})

describe("anything else is a failed try, never a sign-in", () => {
  const answering = (answer: () => Promise<Response>) =>
    ask("backup", { code: "x" }, undefined, answer)

  test.each([
    ["the server failed", async () => new Response("no", { status: 500 })],
    ["a page in place of the answer", async () => new Response("<html>")],
    ["an empty yes", async () => Response.json({})],
    ["a yes that is null", async () => Response.json(null)],
    [
      "words it doesn't know",
      async () => Response.json({ code: "constructor" }, { status: 400 }),
    ],
    ["no connection", () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("%s", async (_, answer) => {
    expect(await answering(answer)).toEqual({ kind: "failed" })
  })

  test("too many tries without a time: a minute", async () => {
    const answer = await answering(
      async () => new Response("", { status: 429 })
    )
    expect(answer).toEqual({ kind: "limited", seconds: 60 })
  })

  describe("a server that never answers", () => {
    beforeEach(() => void vi.useFakeTimers())
    afterEach(() => void vi.useRealTimers())

    test("is given up on after 20 seconds", async () => {
      const answer = answering(() => new Promise(() => {}))
      await vi.advanceTimersByTimeAsync(20_000)
      expect(await answer).toEqual({ kind: "failed" })
    })
  })
})
