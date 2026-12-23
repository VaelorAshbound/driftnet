import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import {
  offerUpdate,
  refresh,
  startWatching,
  takeOver,
  watchForUpdate,
} from "./update.ts"

const ENTRY = "/assets/index-old.js"

/** A worker that says whether the page's code is its own; null: nothing. */
class FakeWorker extends EventTarget {
  state = "installed"
  heard: unknown[] = []
  constructor(readonly answer: boolean | null = false) {
    super()
  }
  postMessage(message: unknown, transfer: MessagePort[] = []) {
    this.heard.push(message)
    if (this.answer !== null) transfer[0]?.postMessage(this.answer)
  }
  to(state: string) {
    this.state = state
    this.dispatchEvent(new Event("statechange"))
  }
}

class FakeRegistration extends EventTarget {
  active: FakeWorker | null = new FakeWorker()
  waiting: FakeWorker | null = null
  installing: FakeWorker | null = null
  update = vi.fn<() => Promise<unknown>>(async () => undefined)
  /** The browser finds a new version, and installs it. */
  async finds(worker: FakeWorker) {
    worker.state = "installing"
    this.installing = worker
    this.dispatchEvent(new Event("updatefound"))
    this.installing = null
    this.waiting = worker
    worker.to("installed")
    await answered()
  }
}

const fakePage = () =>
  Object.assign(new EventTarget(), { visibilityState: "visible" })

/** Long enough for a message there and back. */
const answered = () => new Promise((resolve) => setTimeout(resolve, 20))

function setup(registration = new FakeRegistration()) {
  const page = fakePage()
  const stopped = new AbortController()
  let time = 0
  const offers: (() => Promise<void>)[] = []
  watchForUpdate(
    registration,
    ENTRY,
    (update) => offers.push(update),
    stopped.signal,
    page,
    () => time
  )
  /** You come back to the app after this many minutes. */
  const back = async (minutes: number, state = "visible") => {
    time += minutes * 60_000
    page.visibilityState = state
    page.dispatchEvent(new Event("visibilitychange"))
    await answered()
  }
  return { registration, offers, stop: () => stopped.abort(), back, page }
}

describe("watchForUpdate", () => {
  test("a new version of other code: offered, once it has installed", async () => {
    const { registration, offers } = setup()
    const next = new FakeWorker()
    await registration.finds(next)
    expect(offers).toHaveLength(1)
    expect(next.heard).toEqual([{ type: "IS_THIS_YOURS", entry: ENTRY }])
  })

  test("the page runs that version already: not a word", async () => {
    const { registration, offers } = setup()
    await registration.finds(new FakeWorker(true))
    expect(offers).toEqual([])
  })

  test("one that waited before the page opened is asked too", async () => {
    const registration = new FakeRegistration()
    registration.waiting = new FakeWorker()
    const { offers } = setup(registration)
    await answered()
    expect(offers).toHaveLength(1)
  })

  test("a newer one on its way: the one that waits is older than the page, and not asked", async () => {
    const registration = new FakeRegistration()
    const older = new FakeWorker()
    const newer = new FakeWorker(true)
    registration.waiting = older
    // The page has just loaded: looking finds the version it runs.
    registration.update.mockImplementation(async () => {
      newer.state = "installing"
      registration.installing = newer
    })
    const { offers } = setup(registration)
    await answered()
    await registration.finds(newer)
    expect(offers).toEqual([])
    expect(older.heard).toEqual([])
    expect(newer.heard).toHaveLength(1)
  })

  test("one already installing when the page starts is heard too", async () => {
    const registration = new FakeRegistration()
    const next = new FakeWorker()
    next.state = "installing"
    registration.installing = next
    const { offers } = setup(registration)
    registration.installing = null
    registration.waiting = next
    next.to("installed")
    await answered()
    expect(offers).toHaveLength(1)
  })

  test("replaced before it has answered: not offered", async () => {
    const { registration, offers } = setup()
    const next = new FakeWorker()
    const asked = registration.finds(next)
    registration.waiting = null
    await asked
    expect(next.heard).toHaveLength(1)
    expect(offers).toEqual([])
  })

  test("a page that is current asks again when you come back: the other window may be gone", async () => {
    const { registration, back } = setup()
    const next = new FakeWorker(true)
    await registration.finds(next)
    await back(1)
    expect(next.heard).toHaveLength(2)
  })

  test("out of sight, it asks nothing until you see it", async () => {
    const { registration, offers, back, page } = setup()
    page.visibilityState = "hidden"
    const next = new FakeWorker()
    await registration.finds(next)
    expect(next.heard).toEqual([])
    await back(1)
    expect(offers).toHaveLength(1)
  })

  test("a tap checks the connection before it gives up the version you have", async () => {
    const { registration, offers } = setup()
    const next = new FakeWorker()
    await registration.finds(next)
    registration.update.mockRejectedValueOnce(new TypeError("offline"))
    await expect(offers[0]?.()).rejects.toThrow("offline")
    expect(next.heard).toHaveLength(1)
    const over = offers[0]?.()
    await answered()
    expect(next.heard.at(-1)).toEqual({ type: "SKIP_WAITING" })
    next.to("activating")
    await over
  })

  test("the very first install is no update", async () => {
    const registration = new FakeRegistration()
    registration.active = null
    const { offers } = setup(registration)
    await registration.finds(new FakeWorker())
    expect(offers).toEqual([])
  })

  test("an install that fails, or an update with no worker, offers nothing", async () => {
    const { registration, offers } = setup()
    registration.dispatchEvent(new Event("updatefound"))
    registration.installing = new FakeWorker()
    registration.dispatchEvent(new Event("updatefound"))
    registration.installing.to("redundant")
    await answered()
    expect(offers).toEqual([])
  })

  test("ignored, it isn't offered again; the version after it is", async () => {
    const { registration, offers, back } = setup()
    const next = new FakeWorker()
    await registration.finds(next)
    await back(1)
    expect(offers).toHaveLength(1)
    // Nor is the worker woken up to be asked again.
    expect(next.heard).toHaveLength(1)
    await registration.finds(new FakeWorker())
    expect(offers).toHaveLength(2)
  })

  test("coming back to the app looks for a new version, every ten minutes at most", async () => {
    const { registration, back } = setup()
    await back(9)
    expect(registration.update).not.toHaveBeenCalled()
    await back(1)
    await back(5)
    expect(registration.update).toHaveBeenCalledTimes(1)
    await back(60, "hidden")
    expect(registration.update).toHaveBeenCalledTimes(1)
    await back(0)
    expect(registration.update).toHaveBeenCalledTimes(2)
  })

  test("offline, looking fails quietly", async () => {
    const { registration, back } = setup()
    const unhandled = vi.fn<(reason: unknown) => void>()
    process.on("unhandledRejection", unhandled)
    let looks = 0
    // Not a mock: those handle what they reject with.
    Object.assign(registration, {
      update: () => {
        looks += 1
        return Promise.reject(new TypeError("offline"))
      },
    })
    await back(10)
    process.off("unhandledRejection", unhandled)
    expect(looks).toBe(1)
    expect(unhandled).not.toHaveBeenCalled()
  })

  test("it stops watching", async () => {
    const { registration, offers, stop, back } = setup()
    stop()
    await registration.finds(new FakeWorker())
    await back(60)
    expect(offers).toEqual([])
    expect(registration.update).not.toHaveBeenCalled()
  })
})

describe("with a worker that doesn't answer", () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  test("an older worker (a rollback) doesn't know the question: offered", async () => {
    const registration = new FakeRegistration()
    registration.waiting = new FakeWorker(null)
    const { offers } = setup(registration)
    await vi.advanceTimersByTimeAsync(4999)
    expect(offers).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(offers).toHaveLength(1)
  })

  test("a worker that never takes over holds you up for 3 seconds at most", async () => {
    const registration = new FakeRegistration()
    registration.waiting = new FakeWorker(null)
    let done = false
    void takeOver(registration).then(() => (done = true))
    await vi.advanceTimersByTimeAsync(2999)
    expect(done).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(done).toBe(true)
  })
})

describe("takeOver", () => {
  test("tells the waiting worker, and is done when it has moved on", async () => {
    const registration = new FakeRegistration()
    const next = new FakeWorker()
    registration.waiting = next
    const over = takeOver(registration)
    expect(next.heard).toEqual([{ type: "SKIP_WAITING" }])
    next.to("activating")
    await over
  })

  test("already taken over from another window: nothing to wait for", async () => {
    expect(await takeOver(new FakeRegistration())).toBeUndefined()
  })
})

describe("offerUpdate", () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  type Said = {
    title: string
    type?: string
    actionProps?: { children: string; onClick(): void }
  }
  /** The toast, as it reads now, and how often the page reloaded. */
  function offered(update: () => Promise<void>) {
    const said: Said[] = []
    let reloads = 0
    const focus = vi.fn<(options?: FocusOptions) => void>()
    offerUpdate(
      update,
      {
        add: (toast) => {
          expect(toast.id).toBe("update")
          said.push(toast as Said)
          return "update"
        },
        update: (id, toast) => {
          expect(id).toBe("update")
          // As Base UI does: what isn't named stays.
          said.push({ ...said.at(-1), ...(toast as Said) })
        },
      },
      {
        location: { reload: () => (reloads += 1) },
        document: {
          activeElement: {
            closest: (selector) =>
              (selector === "[data-slot=toast]" ? { focus } : null) as never,
          },
        },
      }
    )
    return {
      now: () => {
        const { title, type, actionProps } = said.at(-1) ?? { title: "" }
        return [title, type, actionProps?.children]
      },
      tap: async () => {
        said.at(-1)?.actionProps?.onClick()
        await vi.advanceTimersByTimeAsync(0)
      },
      reloads: () => reloads,
      focus,
    }
  }
  const OFFER = ["A new version is ready", undefined, "Update"]

  test("a tap says it's at it, changes over, then reloads, once", async () => {
    let done = () => {}
    const toast = offered(() => new Promise((resolve) => (done = resolve)))
    expect(toast.now()).toEqual(OFFER)
    expect(toast.reloads()).toBe(0)
    await toast.tap()
    expect(toast.now()).toEqual(["Updating…", "loading", undefined])
    expect(toast.reloads()).toBe(0)
    done()
    await vi.advanceTimersByTimeAsync(0)
    expect(toast.reloads()).toBe(1)
  })

  test("the button you pressed goes: focus stays in the toast", async () => {
    const toast = offered(async () => undefined)
    await toast.tap()
    expect(toast.focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true })
  })

  test("without a connection it says so, and you keep the app you have", async () => {
    const update = vi
      .fn<() => Promise<void>>(async () => undefined)
      .mockRejectedValueOnce(new TypeError("offline"))
    const toast = offered(update)
    await toast.tap()
    expect(toast.now()).toEqual([
      "Couldn't update. Are you online?",
      undefined,
      "Try again",
    ])
    expect(toast.reloads()).toBe(0)
    await toast.tap()
    expect(toast.reloads()).toBe(1)
  })

  test("a reload that you stopped, to keep what you typed: offered again", async () => {
    const toast = offered(async () => undefined)
    await toast.tap()
    await vi.advanceTimersByTimeAsync(9999)
    expect(toast.now()[0]).toBe("Updating…")
    await vi.advanceTimersByTimeAsync(1)
    expect(toast.now()).toEqual(OFFER)
    expect(toast.reloads()).toBe(1)
  })
})

describe("startWatching", () => {
  test("once there is a worker; never in a browser without them", async () => {
    const registration = new FakeRegistration()
    registration.waiting = new FakeWorker()
    const offer = vi.fn<(update: () => Promise<void>) => void>()
    const container = { ready: Promise.resolve(registration) }
    startWatching(ENTRY, offer, undefined, fakePage())()
    const stop = startWatching(ENTRY, offer, container, fakePage())
    await answered()
    expect(offer).toHaveBeenCalledTimes(1)
    stop()
    await registration.finds(new FakeWorker())
    expect(offer).toHaveBeenCalledTimes(1)
  })

  test("gone before the worker is there: it never starts", async () => {
    const registration = new FakeRegistration()
    registration.waiting = new FakeWorker()
    const offer = vi.fn<(update: () => Promise<void>) => void>()
    const container = { ready: Promise.resolve(registration) }
    startWatching(ENTRY, offer, container, fakePage())()
    await answered()
    expect(offer).not.toHaveBeenCalled()
    // Nor is the waiting worker asked, which could make it take over.
    expect(registration.waiting.heard).toEqual([])
  })
})

describe("refresh", () => {
  /** The page's router; `status` is how its screen came out. */
  const routerWith = (status = "success") => ({
    invalidate: vi.fn<(options: { sync: boolean }) => Promise<void>>(
      async () => undefined
    ),
    state: { matches: [{ status: "success" }, { status }] },
  })
  /** A page that watches, and what Refresh says in it. */
  async function watching(registration = new FakeRegistration()) {
    const offer = vi.fn<(update: () => Promise<void>) => void>()
    const said: unknown[] = []
    const toasts = {
      add: ({ title }: { title?: unknown }) => {
        said.push(title)
        return ""
      },
    }
    const stop = startWatching(
      ENTRY,
      offer,
      { ready: Promise.resolve(registration) },
      fakePage()
    )
    await answered()
    const press = (router = routerWith()) => refresh(router, undefined, toasts)
    return { registration, offer, said, stop, press }
  }

  test("nothing newer: the loaders have run again, and all is up to date", async () => {
    const { registration, said, press, stop } = await watching()
    const router = routerWith()
    expect(await press(router)).toBe(true)
    expect(registration.update).toHaveBeenCalledTimes(1)
    expect(router.invalidate.mock.calls).toEqual([[{ sync: true }]])
    expect(said).toEqual([])
    stop()
  })

  test("a version whose toast you closed is offered once more", async () => {
    const { registration, offer, press, stop } = await watching()
    await registration.finds(new FakeWorker())
    expect(offer).toHaveBeenCalledTimes(1)
    expect(await press()).toBe(false)
    expect(offer).toHaveBeenCalledTimes(2)
    stop()
  })

  test("a new one found just now: its toast says so when it is ready", async () => {
    const { registration, offer, press, stop } = await watching()
    const next = new FakeWorker()
    registration.update.mockImplementation(async () => {
      next.state = "installing"
      registration.installing = next
    })
    expect(await press()).toBe(false)
    expect(offer).not.toHaveBeenCalled()
    await registration.finds(next)
    expect(offer).toHaveBeenCalledTimes(1)
    stop()
  })

  test("one waits that is this page's own version: up to date", async () => {
    const { registration, offer, press, stop } = await watching()
    await registration.finds(new FakeWorker(true))
    expect(await press()).toBe(true)
    expect(offer).not.toHaveBeenCalled()
    stop()
  })

  test("without a connection it says so, and leaves what was loaded", async () => {
    const { registration, said, press, stop } = await watching()
    registration.update.mockRejectedValueOnce(new TypeError("offline"))
    const router = routerWith()
    expect(await press(router)).toBe(false)
    expect(said).toEqual(["Couldn't refresh. Are you online?"])
    expect(router.invalidate).not.toHaveBeenCalled()
    stop()
  })

  test("a screen that failed says so itself", async () => {
    const { said, press, stop } = await watching()
    expect(await press(routerWith("error"))).toBe(false)
    expect(said).toEqual([])
    stop()
  })

  test("a browser without workers still runs the loaders", async () => {
    const { registration, press, stop } = await watching()
    stop()
    const router = routerWith()
    expect(await press(router)).toBe(true)
    expect(router.invalidate).toHaveBeenCalledTimes(1)
    expect(registration.update).not.toHaveBeenCalled()
  })
})
