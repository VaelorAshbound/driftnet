import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { newCookie } from "./cookie-turn"
import { leaveSignedOut, staysFor } from "./page-watch"
import { sessionStatus, watchSession } from "./session-watch"
import { toast } from "#/components/ui/toast"

const MINUTE = 60_000

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** A page that asks; `status` is what the server answers. */
function openPage(status: number, { visible = true } = {}) {
  const document = Object.assign(new EventTarget(), {
    visibilityState: (visible ? "visible" : "hidden") as "visible" | "hidden",
  })
  const replace = vi.fn<(url: string) => void>()
  const ask = vi.fn<() => Promise<number>>(async () => status)
  const stop = watchSession(
    { document, location: { pathname: "/leads", search: "?tab=new", replace } },
    ask
  )
  const show = async (state: "visible" | "hidden") => {
    document.visibilityState = state
    document.dispatchEvent(new Event("visibilitychange"))
    await vi.advanceTimersByTimeAsync(0)
  }
  return {
    ask,
    replace,
    stop,
    /** Away for so long, then back. */
    away: async (minutes: number) => {
      await show("hidden")
      await vi.advanceTimersByTimeAsync(minutes * MINUTE)
      await show("visible")
    },
  }
}

describe("watchSession", () => {
  test("signed out from elsewhere: to the sign-in page, which says so", async () => {
    const { replace } = openPage(401)
    await vi.advanceTimersByTimeAsync(0)
    expect(replace).toHaveBeenCalledExactlyOnceWith(
      "/sign-in?next=%2Fleads%3Ftab%3Dnew&why=signed-out"
    )
  })

  // DN-51: the text was lost, or the browser asked in words of its own.
  test("something typed: it stays, says so, and is over once you are back", async () => {
    vi.useRealTimers()
    const add = vi.spyOn(toast, "add").mockReturnValue("")
    const close = vi.spyOn(toast, "close").mockReturnValue()
    let isTyped = true
    const forget = staysFor(() => isTyped)
    let status = 401
    const document = Object.assign(new EventTarget(), {
      visibilityState: "visible" as const,
    })
    const replace = vi.fn<(url: string) => void>()
    const stop = watchSession(
      { document, location: { pathname: "/", search: "", replace } },
      async () => status
    )
    await expect.poll(() => add.mock.calls).toHaveLength(1)
    expect(add.mock.calls[0]?.[0]).toMatchObject({
      title: "You’re signed out. What’s on this page stays here.",
      timeout: 0,
    })
    expect(replace).not.toHaveBeenCalled()
    // Signed in, in the other tab: asked as you come back, however soon.
    status = 200
    document.dispatchEvent(new Event("visibilitychange"))
    await expect.poll(() => close.mock.calls).toEqual([["signed-out"]])
    stop()

    status = 401
    isTyped = false
    const again = watchSession(
      { document, location: { pathname: "/", search: "", replace } },
      async () => status
    )
    await expect.poll(() => replace.mock.calls).toHaveLength(1)
    again()
    forget()
    vi.restoreAllMocks()
  })

  test("another part of the page found out: asked as you come back, however soon", async () => {
    vi.spyOn(toast, "add").mockReturnValue("")
    const close = vi.spyOn(toast, "close").mockReturnValue()
    const { ask, away } = openPage(200)
    await away(0)
    expect(ask).toHaveBeenCalledOnce()
    const forget = staysFor(() => true)
    expect(leaveSignedOut(undefined)).toBe(false)
    await away(1)
    expect(ask).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
    await expect.poll(() => close.mock.calls).toEqual([["signed-out"]])
    forget()
    vi.restoreAllMocks()
  })

  test("still signed in: the page stays", async () => {
    const { ask, replace, away } = openPage(200)
    await away(60)
    expect(ask).toHaveBeenCalledTimes(2)
    expect(replace).not.toHaveBeenCalled()
  })

  test("coming back asks again, but not every time", async () => {
    const { ask, away } = openPage(200)
    await away(1)
    await away(3)
    expect(ask).toHaveBeenCalledOnce()
    await away(1)
    expect(ask).toHaveBeenCalledTimes(2)
  })

  // No connection, a database that is down, too many calls.
  test.each([0, 429, 500, 503])(
    "%i says nothing about the session: stay, and ask next time",
    async (status) => {
      const { ask, replace, away } = openPage(status)
      await away(1)
      expect(ask).toHaveBeenCalledTimes(2)
      expect(replace).not.toHaveBeenCalled()
    }
  )

  test("a page opened in the background waits until it is looked at", async () => {
    const { ask, away } = openPage(200, { visible: false })
    await vi.advanceTimersByTimeAsync(0)
    expect(ask).not.toHaveBeenCalled()
    await away(0)
    expect(ask).toHaveBeenCalledOnce()
  })

  test("a page that is gone asks no more", async () => {
    const { ask, stop, away } = openPage(200)
    stop()
    await away(10)
    expect(ask).toHaveBeenCalledOnce()
  })
})

describe("sessionStatus", () => {
  test("is what a page asks, in turn with a new sign-in", async () => {
    const send = vi.fn<typeof fetch>(async () => new Response("{}"))
    vi.stubGlobal("fetch", send)
    const document = Object.assign(new EventTarget(), {
      visibilityState: "visible" as const,
    })
    const location = { pathname: "/", search: "", replace: vi.fn<() => void>() }
    let signedIn = () => {}
    void newCookie(() => new Promise<void>((resolve) => (signedIn = resolve)))
    const stop = watchSession({ document, location })
    await vi.advanceTimersByTimeAsync(100)
    expect(send).not.toHaveBeenCalled()
    signedIn()
    await vi.advanceTimersByTimeAsync(0)
    expect(send).toHaveBeenCalledOnce()
    stop()
  })

  test("asks our own API", async () => {
    const answer = new Response("{}")
    const send = vi.fn<typeof fetch>(async () => answer)
    vi.stubGlobal("fetch", send)
    expect(await sessionStatus()).toBe(200)
    // Read to its end, or the browser keeps the request open.
    expect(answer.bodyUsed).toBe(true)
    expect(send).toHaveBeenCalledWith("/api/rpc/foundation/session/current", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    })
  })

  test("without a connection there is no answer", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch")
    })
    expect(await sessionStatus()).toBe(0)
  })
})
