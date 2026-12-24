import { describe, expect, test, vi } from "vite-plus/test"
import {
  humanCheck,
  type HumanCheck,
  type Turnstile,
  type WidgetOptions,
} from "./human-check.ts"

// DN-17: Turnstile on the sign-in screen, with Cloudflare's script played
// here. e2e/sign-in.spec.ts runs the real one.
const settled = () => new Promise((resolve) => setTimeout(resolve))
const box = { clientWidth: 360 } as HTMLElement

function play(more: { box?: HTMLElement; dark?: boolean } = {}) {
  const widgets: WidgetOptions[] = []
  const turnstile = {
    render: vi.fn<Turnstile["render"]>((_box, options) => {
      widgets.push(options)
      return `widget-${widgets.length}`
    }),
    reset: vi.fn<Turnstile["reset"]>(),
    remove: vi.fn<Turnstile["remove"]>(),
  }
  const load = vi
    .fn<() => Promise<Turnstile>>()
    .mockImplementation(async () => turnstile)
  const onAsking = vi.fn<(asking: boolean) => void>()
  const onFailed = vi.fn<(why: string) => void>()
  const start = () =>
    humanCheck({
      box,
      dark: false,
      siteKey: "a site key",
      load,
      onAsking,
      onFailed,
      ...more,
    })
  const widget = () => {
    const last = widgets.at(-1)
    if (!last) throw new Error("no widget yet")
    return last
  }
  return { start, widget, turnstile, load, onAsking, onFailed }
}

type Played = ReturnType<typeof play> & { check: HumanCheck }

/** What a waiting try has got so far. */
function outcome(token: Promise<string | undefined>) {
  const seen: { got?: string | undefined }[] = []
  void token.then((got) => seen.push({ got }))
  return seen
}

describe("a token", () => {
  test("that is there already is taken at once, and only once", async () => {
    const { start, widget } = play()
    const check = start()
    await settled()
    widget().callback("one")
    expect(await check.take()).toBe("one")
    const second = outcome(check.take())
    await settled()
    expect(second).toEqual([])
    widget().callback("two")
    await settled()
    expect(second).toEqual([{ got: "two" }])
  })

  test("is waited for, from before the script is there", async () => {
    const { start, widget } = play()
    const token = outcome(start().take())
    await settled()
    expect(token).toEqual([])
    widget().callback("one")
    await settled()
    expect(token).toEqual([{ got: "one" }])
  })

  test("goes to the try that waits for it, not to an earlier one", async () => {
    const { start, widget } = play()
    const check = start()
    const first = outcome(check.take())
    await settled()
    widget().callback("one")
    check.renew()
    // Nobody waits for this one: it is kept for the next try.
    widget().callback("two")
    expect(await check.take()).toBe("two")
    expect(first).toEqual([{ got: "one" }])
  })

  test("that ran out is not used", async () => {
    const { start, widget } = play()
    const check = start()
    await settled()
    widget().callback("old")
    widget()["expired-callback"]()
    const token = outcome(check.take())
    await settled()
    expect(token).toEqual([])
    widget().callback("new")
    await settled()
    expect(token).toEqual([{ got: "new" }])
  })

  test("another is asked for after a try, and the old one is gone", async () => {
    const { start, widget, turnstile } = play()
    const check = start()
    await settled()
    widget().callback("one")
    check.renew()
    expect(turnstile.reset).toHaveBeenCalledExactlyOnceWith("widget-1")
    const token = outcome(check.take())
    await settled()
    expect(token).toEqual([])
  })
})

describe("the widget", () => {
  test("shows itself only when it has to ask, in our theme and for sign-in", async () => {
    const { start, turnstile } = play()
    start()
    await settled()
    expect(turnstile.render).toHaveBeenCalledExactlyOnceWith(
      box,
      expect.objectContaining({
        sitekey: "a site key",
        action: "sign-in",
        appearance: "interaction-only",
        theme: "light",
        size: "flexible",
      })
    )
  })

  test("by night, and in a card too narrow for the wide one", async () => {
    const { start, widget } = play({
      dark: true,
      box: { clientWidth: 299 } as HTMLElement,
    })
    start()
    await settled()
    expect(widget()).toMatchObject({ theme: "dark", size: "compact" })
  })

  test("says when it asks, and when it has its answer", async () => {
    const { start, widget, onAsking } = play()
    start()
    await settled()
    widget()["before-interactive-callback"]()
    expect(onAsking.mock.calls).toEqual([[true]])
    widget()["after-interactive-callback"]()
    expect(onAsking.mock.calls).toEqual([[true], [false]])
  })
})

describe("when it doesn't work", () => {
  test("an error lets go of the try that waits, and is told with its code", async () => {
    const { start, widget, onAsking, onFailed } = play()
    const token = outcome(start().take())
    await settled()
    // Handled: Turnstile would warn on the console otherwise.
    expect(widget()["error-callback"]("110200")).toBe(true)
    await settled()
    expect(token).toEqual([{ got: undefined }])
    expect(onFailed.mock.calls).toEqual([["110200"]])
    expect(onAsking).toHaveBeenLastCalledWith(false)
  })

  test("the next try starts it again", async () => {
    const { start, widget, turnstile } = play()
    const check = start()
    await settled()
    widget()["error-callback"]("300010")
    const token = outcome(check.take())
    expect(turnstile.reset).toHaveBeenCalledExactlyOnceWith("widget-1")
    widget().callback("one")
    await settled()
    expect(token).toEqual([{ got: "one" }])
  })

  test("a token it finds by itself after an error counts", async () => {
    const { start, widget, turnstile } = play()
    const check = start()
    await settled()
    widget()["error-callback"]("300010")
    widget().callback("one")
    expect(await check.take()).toBe("one")
    expect(turnstile.reset).not.toHaveBeenCalled()
  })

  test("no answer at all: a try waits fifteen seconds, not for good", async ({
    onTestFinished,
  }) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    onTestFinished(() => void vi.useRealTimers())
    const { start, widget, onFailed } = play()
    const check = start()
    const token = outcome(check.take())
    await vi.advanceTimersByTimeAsync(14_000)
    expect(token).toEqual([])
    await vi.advanceTimersByTimeAsync(1_000)
    expect(token).toEqual([{ got: undefined }])
    expect(onFailed.mock.calls).toEqual([["no answer"]])
    // It came after all: good for the next one.
    widget().callback("late")
    expect(await check.take()).toBe("late")
    expect(vi.getTimerCount()).toBe(0)
  })

  test("but as long as it takes while a person is asked", async ({
    onTestFinished,
  }) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    onTestFinished(() => void vi.useRealTimers())
    const { start, widget, onFailed } = play()
    const token = outcome(start().take())
    await vi.advanceTimersByTimeAsync(1_000)
    widget()["before-interactive-callback"]()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(token).toEqual([])
    widget()["after-interactive-callback"]()
    await vi.advanceTimersByTimeAsync(15_000)
    expect(token).toEqual([{ got: undefined }])
    expect(onFailed).toHaveBeenCalledOnce()
  })

  test.each([
    ["has its token", (it: Played) => it.widget().callback("one")],
    ["went with its page", (it: Played) => it.check.stop()],
  ])("a try that %s is timed no more", async (_, end) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    const played = play()
    const check = played.start()
    await vi.advanceTimersByTimeAsync(1)
    const token = check.take()
    expect(vi.getTimerCount()).toBe(1)
    end({ ...played, check })
    await token
    const left = vi.getTimerCount()
    vi.useRealTimers()
    expect(left).toBe(0)
  })

  test("nothing is timed when no try waits", async ({ onTestFinished }) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    onTestFinished(() => void vi.useRealTimers())
    const { start, widget, onFailed } = play()
    start()
    await vi.advanceTimersByTimeAsync(1)
    widget()["before-interactive-callback"]()
    widget()["after-interactive-callback"]()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(onFailed).not.toHaveBeenCalled()
  })

  test("a browser it can't run in", async () => {
    const { start, widget, onFailed } = play()
    const token = outcome(start().take())
    await settled()
    widget()["unsupported-callback"]()
    await settled()
    expect(token).toEqual([{ got: undefined }])
    expect(onFailed.mock.calls).toEqual([["unsupported"]])
  })

  test("a script that doesn't load is loaded again by the next try", async () => {
    const { start, widget, load, onFailed } = play()
    load.mockRejectedValueOnce(new Error("blocked"))
    const check = start()
    expect(await check.take()).toBeUndefined()
    expect(onFailed.mock.calls).toEqual([["blocked"]])
    const token = outcome(check.take())
    await settled()
    expect(load).toHaveBeenCalledTimes(2)
    widget().callback("one")
    await settled()
    expect(token).toEqual([{ got: "one" }])
  })

  test("so is a widget it refuses to make", async () => {
    const { start, turnstile, onFailed } = play()
    turnstile.render.mockReturnValueOnce(undefined)
    expect(await start().take()).toBeUndefined()
    expect(onFailed.mock.calls).toEqual([["no widget"]])
  })
})

describe("leaving the step", () => {
  test("takes the widget away and lets go of a try", async () => {
    const { start, turnstile } = play()
    const check = start()
    const token = outcome(check.take())
    await settled()
    check.stop()
    await settled()
    expect(turnstile.remove).toHaveBeenCalledExactlyOnceWith("widget-1")
    expect(token).toEqual([{ got: undefined }])
  })

  test("before the script is there: no widget, and no word of a failure", async () => {
    const { start, turnstile, load, onFailed } = play()
    start().stop()
    load.mockRejectedValueOnce(new Error("blocked"))
    start().stop()
    await settled()
    expect(turnstile.render).not.toHaveBeenCalled()
    expect(onFailed).not.toHaveBeenCalled()
  })
})
