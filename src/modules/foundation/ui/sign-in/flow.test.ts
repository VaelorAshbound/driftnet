import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { TEST_SITE_KEY, TOKEN_HEADER } from "#/lib/turnstile.ts"
import { errorReporter } from "../error-reporting.ts"
import { focusField, sendForm } from "../form.ts"
import { signInFlow } from "./flow.ts"
import type { Turnstile, WidgetOptions } from "./human-check.ts"

// DN-17: the sign-in screen without its looks: what a press does, and what
// each answer changes. The server's side is ask.test.ts.
type Fetch = (
  url: string,
  init: { headers: Record<string, string>; body: string }
) => Promise<Response>

const email = "owner@example.com"
const password = "correct horse battery"
const form = (fields: Record<string, string>) => {
  const typed = new FormData()
  for (const [name, value] of Object.entries(fields)) typed.set(name, value)
  return typed
}
const PASSWORD = form({ email: ` ${email} `, password })
const refused = (code: string) => Response.json({ code }, { status: 401 })
const CODE_NEXT = () => Response.json({ twoFactorRedirect: true })
const SIGNED_IN = () => Response.json({ user: {} })
const LIMITED = (seconds: number) =>
  new Response("", {
    status: 429,
    headers: { "retry-after": String(seconds) },
  })

const server = vi.fn<Fetch>()
beforeEach(() => {
  server.mockReset()
  vi.stubGlobal("fetch", server)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** The screen, with a Turnstile that says yes unless told otherwise. */
async function screen({
  answers = true,
  focused = (): string | undefined => undefined,
  loadLater = undefined as
    | Parameters<typeof signInFlow>[0]["loadLater"]
    | undefined,
} = {}) {
  const widgets: WidgetOptions[] = []
  const reset = vi.fn<Turnstile["reset"]>(() =>
    widgets.at(-1)?.callback("fresh")
  )
  const remove = vi.fn<Turnstile["remove"]>()
  const turnstile: Turnstile = {
    render(_box, options) {
      widgets.push(options)
      if (answers) options.callback("token 1")
      return "widget"
    },
    reset,
    remove,
  }
  const onDone = vi.fn<() => void>()
  const flow = signInFlow({
    onDone,
    load: async () => turnstile,
    focused,
    ...(loadLater && { loadLater }),
  })
  const box = {
    clientWidth: 360,
    ownerDocument: {
      documentElement: { classList: { contains: () => true } },
      location: { hostname: "localhost" },
    },
  } as unknown as HTMLElement
  const leave = flow.humanCheckIn(box)
  await vi.waitFor(() => expect(widgets).toHaveLength(1))
  return { flow, widgets, reset, remove, onDone, leave }
}

/** The screen at the code step. */
async function atCode(how: Parameters<typeof screen>[0] = {}) {
  const all = await screen(how)
  server.mockResolvedValueOnce(CODE_NEXT())
  await all.flow.send(PASSWORD)
  return all
}

test("what brought you here is said until the first try", async () => {
  const flow = signInFlow({ onDone: () => {}, trouble: "signed-out" })
  expect(flow.state().trouble).toBe("signed-out")
  await flow.send(new FormData())
  expect(flow.state().trouble).toBeNull()
})

describe("the password", () => {
  test("right: on to the code, with the focus in its field", async () => {
    const { flow } = await atCode()
    expect(flow.state()).toMatchObject({
      step: "code",
      busy: false,
      focus: { field: "code" },
    })
    const [, init] = server.mock.calls[0] ?? []
    expect(JSON.parse(init?.body ?? "")).toEqual({ email, password })
    expect(init?.headers[TOKEN_HEADER]).toBe("token 1")
  })

  test("on a trusted device: in, and busy until the page has gone", async () => {
    const { flow, onDone } = await screen()
    server.mockResolvedValueOnce(SIGNED_IN())
    await flow.send(PASSWORD)
    expect(onDone).toHaveBeenCalledOnce()
    expect(flow.state().busy).toBe(true)
  })

  test("wrong: said for both fields, and the next try has a new token", async () => {
    const { flow, reset } = await screen()
    server.mockImplementation(async () => refused("INVALID_EMAIL_OR_PASSWORD"))
    await flow.send(PASSWORD)
    expect(flow.state()).toMatchObject({
      step: "password",
      busy: false,
      problems: { both: "Email or password is wrong." },
      focus: { field: "password" },
    })
    expect(reset).toHaveBeenCalledOnce()
    const { focus } = flow.state()
    await flow.send(PASSWORD)
    expect(server.mock.lastCall?.[1].headers[TOKEN_HEADER]).toBe("fresh")
    // A new one each time, or the field wouldn't get its focus back.
    expect(flow.state().focus).not.toBe(focus)
  })

  test.each([
    [{}, { email: "Enter your email.", password: "Enter your password." }],
    [{ email }, { password: "Enter your password." }],
    [
      { email: "owner", password },
      { email: "That doesn’t look like an email address." },
    ],
  ])("%j is asked for before anything is sent", async (typed, problems) => {
    const { flow } = await screen()
    await flow.send(form(typed))
    expect(flow.state().problems).toEqual(problems)
    expect(flow.state().focus).toEqual({
      field: "email" in problems ? "email" : "password",
    })
    expect(server).not.toHaveBeenCalled()
  })

  test("goes once, however often the button is pressed", async () => {
    const { flow } = await screen()
    server.mockResolvedValue(CODE_NEXT())
    await Promise.all([flow.send(PASSWORD), flow.send(PASSWORD)])
    expect(server).toHaveBeenCalledOnce()
  })

  test("what went wrong before is gone while a new try is on its way", async () => {
    const { flow } = await screen()
    server.mockResolvedValueOnce(new Response("", { status: 500 }))
    await flow.send(PASSWORD)
    expect(flow.state()).toMatchObject({ busy: false, trouble: "failed" })
    server.mockResolvedValueOnce(CODE_NEXT())
    const sent = flow.send(PASSWORD)
    expect(flow.state()).toMatchObject({ busy: true, trouble: null })
    await sent
  })

  test("so is what was wrong with a field", async () => {
    const { flow } = await screen()
    server.mockResolvedValueOnce(refused("INVALID_EMAIL_OR_PASSWORD"))
    await flow.send(PASSWORD)
    expect(flow.state().problems).not.toBeNull()
    server.mockResolvedValueOnce(CODE_NEXT())
    const sent = flow.send(PASSWORD)
    expect(flow.state()).toMatchObject({ busy: true, problems: null })
    await sent
  })

  test("and when a field turns out to be empty", async () => {
    const { flow } = await screen()
    server.mockResolvedValueOnce(new Response("", { status: 500 }))
    await flow.send(PASSWORD)
    await flow.send(form({ email }))
    expect(flow.state()).toMatchObject({
      trouble: null,
      problems: { password: "Enter your password." },
    })
  })
})

describe("the check that it's a person", () => {
  test("is started for this site, in the page's theme", async () => {
    const { widgets } = await screen()
    expect(widgets[0]).toMatchObject({ sitekey: TEST_SITE_KEY, theme: "dark" })
  })

  test("the try waits while it asks, then goes by itself", async () => {
    const { flow, widgets } = await screen({ answers: false })
    server.mockResolvedValueOnce(CODE_NEXT())
    const sent = flow.send(PASSWORD)
    widgets[0]?.["before-interactive-callback"]()
    expect(flow.state()).toMatchObject({ asking: true, busy: true })
    expect(server).not.toHaveBeenCalled()
    widgets[0]?.["after-interactive-callback"]()
    widgets[0]?.callback("token 1")
    await sent
    expect(flow.state()).toMatchObject({ step: "code", asking: false })
  })

  test("doesn't work: nothing is sent, and we hear of it", async () => {
    const report = vi.spyOn(errorReporter, "report").mockResolvedValue("")
    const { flow, widgets } = await screen({ answers: false })
    const sent = flow.send(PASSWORD)
    widgets[0]?.["error-callback"]("110200")
    await sent
    expect(flow.state()).toMatchObject({ busy: false, trouble: "not-human" })
    expect(server).not.toHaveBeenCalled()
    expect(report.mock.calls[0]?.[0]).toMatchObject({
      message: "Error: Turnstile: 110200",
      route: "/sign-in",
    })
  })

  test("takes too long: it goes on, and what it finds is for the next try", async () => {
    vi.spyOn(errorReporter, "report").mockResolvedValue("")
    const { flow, widgets, reset } = await screen({ answers: false })
    vi.useFakeTimers()
    const sent = flow.send(PASSWORD)
    await vi.advanceTimersByTimeAsync(15_000)
    await sent
    expect(flow.state()).toMatchObject({ busy: false, trouble: "not-human" })
    // Started again, it would never get there on a weak connection.
    expect(reset).not.toHaveBeenCalled()
    widgets[0]?.callback("slow")
    server.mockResolvedValueOnce(CODE_NEXT())
    await flow.send(PASSWORD)
    expect(server.mock.lastCall?.[1].headers[TOKEN_HEADER]).toBe("slow")
    expect(flow.state().step).toBe("code")
  })

  test("goes with its step", async () => {
    const { remove, leave } = await screen()
    leave?.()
    expect(remove).toHaveBeenCalledOnce()
    // React also calls a ref with nothing.
    expect(signInFlow({ onDone: () => {} }).humanCheckIn(null)).toBeUndefined()
  })
})

describe("the code", () => {
  test("right: in", async () => {
    const { flow, onDone } = await atCode()
    server.mockResolvedValueOnce(SIGNED_IN())
    await flow.send(form({ code: " 204816 ", trustDevice: "on" }))
    expect(onDone).toHaveBeenCalledOnce()
    expect(server.mock.lastCall).toEqual([
      "/api/auth/two-factor/verify-totp",
      expect.objectContaining({
        body: '{"code":"204816","trustDevice":true}',
      }),
    ])
  })

  test("wrong: said at the field", async () => {
    const { flow } = await atCode()
    server.mockResolvedValueOnce(refused("INVALID_CODE"))
    await flow.send(form({ code: "204816" }))
    expect(server.mock.lastCall?.[1].body).toContain('"trustDevice":false')
    expect(flow.state()).toMatchObject({
      step: "code",
      problems: {
        code: "That code didn’t work. Codes change every 30 seconds.",
      },
      focus: { field: "code" },
    })
  })

  test("a backup code, wrong and then right", async () => {
    const { flow, onDone } = await atCode()
    flow.go("backup")
    server.mockResolvedValueOnce(refused("INVALID_BACKUP_CODE"))
    await flow.send(form({ code: "abcde" }))
    expect(flow.state().problems).toEqual({
      code: "That code didn’t work. Each one works only once.",
    })
    server.mockResolvedValueOnce(SIGNED_IN())
    await flow.send(form({ code: "abcde-12345" }))
    expect(server.mock.lastCall).toEqual([
      "/api/auth/two-factor/verify-backup-code",
      expect.objectContaining({ body: '{"code":"abcde-12345"}' }),
    ])
    expect(onDone).toHaveBeenCalledOnce()
  })

  test.each(["abcde12345", "abcde 12345", " abcde – 12345 "])(
    "a backup code typed as %j is the same one",
    async (typed) => {
      const { flow } = await atCode()
      flow.go("backup")
      server.mockResolvedValueOnce(SIGNED_IN())
      await flow.send(form({ code: typed }))
      expect(server.mock.lastCall?.[1].body).toBe('{"code":"abcde-12345"}')
    }
  )

  test.each([
    ["code", "20481", "Enter the 6 digits from your authenticator app."],
    ["code", "", "Enter the 6 digits from your authenticator app."],
    ["backup", " ", "Enter a backup code."],
  ] as const)("%s %j is asked for again", async (step, code, problem) => {
    const { flow } = await atCode()
    flow.go(step)
    await flow.send(form({ code }))
    expect(flow.state().problems).toEqual({ code: problem })
    expect(server).toHaveBeenCalledOnce()
  })

  test("too late after the password: back to it, and why", async () => {
    const { flow } = await atCode()
    server.mockResolvedValueOnce(refused("INVALID_TWO_FACTOR_COOKIE"))
    await flow.send(form({ code: "204816" }))
    expect(flow.state()).toMatchObject({
      step: "password",
      email,
      trouble: "expired",
      busy: false,
      focus: { field: "password" },
    })
  })

  test("too many wrong ones: back to the password, and why", async () => {
    const { flow } = await atCode()
    server.mockResolvedValueOnce(refused("TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE"))
    await flow.send(form({ code: "204816" }))
    expect(flow.state()).toMatchObject({
      step: "password",
      email,
      trouble: "used-up",
    })
  })
})

describe("a problem speaks up by itself", () => {
  test("only when its field has the focus already", async () => {
    let field = "email"
    const { flow } = await screen({ focused: () => field })
    server.mockImplementation(async () => refused("INVALID_EMAIL_OR_PASSWORD"))
    await flow.send(PASSWORD)
    // The focus goes to the password, and is told there.
    expect(flow.state().aloud).toBeNull()
    field = "password"
    await flow.send(PASSWORD)
    expect(flow.state().aloud).toMatchObject({ field: "password" })
  })

  test("again when it is the same one again", async () => {
    const { flow } = await atCode({ focused: () => "code" })
    await flow.send(form({ code: "" }))
    const first = flow.state().aloud
    await flow.send(form({ code: "" }))
    expect(first).toMatchObject({ field: "code" })
    expect(flow.state().aloud?.nth).not.toBe(first?.nth)
  })

  test("and is over with the next step", async () => {
    const { flow } = await atCode({ focused: () => "code" })
    await flow.send(form({ code: "" }))
    flow.go("backup")
    expect(flow.state().aloud).toBeNull()
  })
})

describe("going back", () => {
  test("keeps the email, and starts clean", async () => {
    const { flow } = await atCode()
    server.mockResolvedValueOnce(refused("INVALID_CODE"))
    await flow.send(form({ code: "204816" }))
    flow.go("password")
    expect(flow.state()).toMatchObject({
      email,
      problems: null,
      trouble: null,
      focus: { field: "password" },
    })
  })

  test("without an email yet, that is the field to fill in", () => {
    const flow = signInFlow({ onDone: () => {} })
    flow.go("password")
    expect(flow.state().focus).toEqual({ field: "email" })
  })

  test("while a code is on its way: a refusal is dropped, a yes is a yes", async () => {
    for (const [answer, times] of [
      [refused("INVALID_CODE"), 0],
      [SIGNED_IN(), 1],
    ] as const) {
      const { flow, onDone } = await atCode()
      server.mockResolvedValueOnce(answer)
      const sent = flow.send(form({ code: "204816" }))
      flow.go("password")
      const before = flow.state()
      await sent
      expect(flow.state()).toBe(before)
      expect(onDone).toHaveBeenCalledTimes(times)
    }
  })
})

describe("what stands in the way", () => {
  function phone(onLine = true) {
    const host = Object.assign(new EventTarget(), { navigator: { onLine } })
    const turn = (on: boolean) => {
      host.navigator.onLine = on
      host.dispatchEvent(new Event(on ? "online" : "offline"))
    }
    return { host, turn }
  }

  test("no connection: nothing is sent until it's back", async () => {
    const { flow } = await screen()
    const { host, turn } = phone(false)
    const stop = flow.watch(host)
    expect(flow.state().offline).toBe(true)
    await flow.send(PASSWORD)
    expect(server).not.toHaveBeenCalled()
    turn(true)
    expect(flow.state().offline).toBe(false)
    turn(false)
    expect(flow.state().offline).toBe(true)
    stop()
    turn(true)
    expect(flow.state().offline).toBe(true)
  })

  test("the next step knows it too", async () => {
    const { flow } = await atCode()
    const stop = flow.watch(phone(false).host)
    flow.go("backup")
    expect(flow.state()).toMatchObject({ step: "backup", offline: true })
    stop()
  })

  test("too many tries: the minutes count down, and tell only when they change", async () => {
    const { flow } = await screen()
    vi.useFakeTimers()
    const stop = flow.watch(phone().host)
    server.mockResolvedValueOnce(LIMITED(90))
    await flow.send(PASSWORD)
    expect(flow.state()).toMatchObject({ busy: false, minutes: 2 })
    await flow.send(PASSWORD)
    expect(server).toHaveBeenCalledOnce()

    const changed = vi.fn<() => void>()
    const unsubscribe = flow.subscribe(changed)
    vi.advanceTimersByTime(31_000)
    expect(flow.state().minutes).toBe(1)
    vi.advanceTimersByTime(60_000)
    expect(flow.state().minutes).toBe(0)
    expect(changed).toHaveBeenCalledTimes(2)
    unsubscribe()
    server.mockResolvedValueOnce(CODE_NEXT())
    await flow.send(PASSWORD)
    expect(flow.state().step).toBe("code")
    expect(changed).toHaveBeenCalledTimes(2)
    stop()
    expect(vi.getTimerCount()).toBe(0)
  })
})

test("the wait is over: said, until the next try", async () => {
  const { flow } = await screen()
  vi.useFakeTimers()
  const host = Object.assign(new EventTarget(), { navigator: { onLine: true } })
  const stop = flow.watch(host)
  vi.advanceTimersByTime(2_000)
  expect(flow.state().trouble).toBeNull()
  server.mockResolvedValueOnce(LIMITED(30))
  await flow.send(PASSWORD)
  vi.advanceTimersByTime(29_000)
  expect(flow.state()).toMatchObject({ minutes: 1, trouble: null })
  vi.advanceTimersByTime(2_000)
  expect(flow.state()).toMatchObject({ minutes: 0, trouble: "waited" })
  server.mockResolvedValueOnce(CODE_NEXT())
  await flow.send(PASSWORD)
  expect(flow.state().trouble).toBeNull()
  stop()
})

describe("on the page", () => {
  test("a form is sent by us, with what is in it, not by the browser", () => {
    const form = {} as HTMLFormElement
    // Node's own takes no form.
    vi.stubGlobal(
      "FormData",
      class {
        constructor(readonly of: unknown) {}
      }
    )
    const event = { preventDefault: vi.fn<() => void>(), currentTarget: form }
    const send = vi.fn<(typed: FormData) => Promise<void>>()
    sendForm(send)(event)
    expect(event.preventDefault).toHaveBeenCalledOnce()
    expect(send.mock.calls).toEqual([[{ of: form }]])
  })

  test("the field gets the focus, with what it holds selected", () => {
    const done: string[] = []
    const page = {
      getElementById: (id: string) => ({
        focus: () => done.push(`focus ${id}`),
        select: () => done.push(`select ${id}`),
      }),
    }
    focusField(null, page)
    expect(done).toEqual([])
    focusField({ field: "code" }, page)
    expect(done).toEqual(["focus code", "select code"])
  })
})

describe("a forgotten password", () => {
  const LINK_SENT = () => Response.json({ status: true, message: "If …" })

  test("the email you typed comes along, and the link is asked for", async () => {
    const LaterStep = () => null
    const { flow } = await screen({ loadLater: async () => ({ LaterStep }) })
    await flow.forgot(form({ email: ` ${email} `, password: "" }))
    expect(flow.state()).toMatchObject({
      step: "forgot",
      email,
      focus: { field: "email" },
    })
    expect(flow.state().Later).toBe(LaterStep)
    server.mockResolvedValueOnce(LINK_SENT())
    await flow.send(form({ email }))
    expect(flow.state()).toMatchObject({
      step: "sent",
      busy: false,
      focus: { field: "sign-in-title" },
    })
    const [url, init] = server.mock.calls[0] ?? []
    expect(url).toBe("/api/auth/request-password-reset")
    expect(JSON.parse(init?.body ?? "")).toEqual({ email })
    expect(init?.headers[TOKEN_HEADER]).toBe("token 1")
  })

  test("its button has the form it is part of", async () => {
    const { flow } = await screen()
    await flow.onForgot({ currentTarget: new EventTarget() })
    expect(flow.state()).toMatchObject({ step: "forgot", email: "" })
  })

  test("no email: asked for before anything is sent", async () => {
    const { flow } = await screen()
    await flow.forgot()
    await flow.send(form({ email: "" }))
    expect(flow.state().problems).toEqual({ email: "Enter your email." })
    expect(server).not.toHaveBeenCalled()
  })

  test("the address can ask for it: a link that no longer works leads here", async () => {
    const { flow } = await screen()
    const host = Object.assign(new EventTarget(), {
      navigator: { onLine: true },
      location: { hash: "#forgot" },
    })
    const stop = flow.watch(host)
    await vi.waitFor(() => expect(flow.state().step).toBe("forgot"))
    stop()
  })

  test("a step whose code never comes is said, and nothing hangs", async () => {
    const { flow } = await screen({
      loadLater: async () => {
        throw new TypeError("Failed to fetch dynamically imported module")
      },
    })
    await flow.forgot()
    expect(flow.state()).toMatchObject({
      step: "password",
      trouble: "not-loaded",
    })
    server.mockResolvedValueOnce(CODE_NEXT())
    await flow.send(PASSWORD)
    expect(flow.state()).toMatchObject({
      step: "password",
      busy: false,
      trouble: "not-loaded",
    })
  })

  test("one that hangs: said soon, and given up", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    const { flow } = await screen({ loadLater: () => new Promise(() => {}) })
    const opened = flow.forgot()
    expect(flow.state().trouble).toBeNull()
    await vi.advanceTimersByTimeAsync(500)
    expect(flow.state()).toMatchObject({ busy: false, trouble: "loading" })
    await vi.advanceTimersByTimeAsync(20_000)
    await opened
    expect(flow.state().trouble).toBe("not-loaded")

    server.mockResolvedValueOnce(CODE_NEXT())
    const sent = flow.send(PASSWORD)
    await vi.advanceTimersByTimeAsync(1000)
    // The button says it is at it already.
    expect(flow.state()).toMatchObject({ busy: true, trouble: null })
    await vi.advanceTimersByTimeAsync(20_000)
    await sent
    expect(flow.state()).toMatchObject({ busy: false, trouble: "not-loaded" })
  })

  test("a step that comes late, after something else: it stays away", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    const come: (() => void)[] = []
    const { flow } = await screen({
      loadLater: () =>
        new Promise((resolve) =>
          come.push(() => resolve({ LaterStep: () => null }))
        ),
    })
    const opened = flow.forgot()
    server.mockResolvedValueOnce(refused("INVALID_EMAIL_OR_PASSWORD"))
    await flow.send(PASSWORD)
    await vi.advanceTimersByTimeAsync(500)
    for (const now of come) now()
    await opened
    expect(flow.state()).toMatchObject({ step: "password", trouble: null })
    expect(flow.state().problems).not.toBeNull()
  })

  test("not while a try is on its way", async () => {
    const { flow } = await screen()
    server.mockReturnValueOnce(new Promise(() => {}))
    void flow.send(PASSWORD)
    await flow.forgot()
    expect(flow.state()).toMatchObject({ step: "password", busy: true })
  })

  test("an address the server won't have is told at its field", async () => {
    const { flow } = await screen()
    await flow.forgot()
    server.mockResolvedValueOnce(refused("VALIDATION_ERROR"))
    await flow.send(form({ email: "me@example..com" }))
    expect(flow.state()).toMatchObject({
      step: "forgot",
      problems: { email: "That doesn’t look like an email address." },
      focus: { field: "email" },
    })
  })
})
