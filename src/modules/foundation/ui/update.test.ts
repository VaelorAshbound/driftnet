import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { staysFor } from "./page-watch"
import {
  catchUp,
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

/** Whether the server answers something small, asked beside the look. */
const server = (answers: boolean) => {
  const asked = vi.fn<typeof fetch>(() =>
    answers ? Promise.resolve(new Response()) : new Promise(() => {})
  )
  vi.stubGlobal("fetch", asked)
  return asked
}
afterEach(() => void vi.unstubAllGlobals())

/** Long enough for a message there and back. */
const answered = () => new Promise((resolve) => setTimeout(resolve, 20))

function setup(registration = new FakeRegistration()) {
  const page = fakePage()
  const stopped = new AbortController()
  let time = 0
  const offers: (() => Promise<void>)[] = []
  const look = watchForUpdate(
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
  const stop = () => stopped.abort()
  return { registration, offers, stop, back, page, look }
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

  test("a look by hand counts: the next ten minutes start there", async () => {
    const { registration, back, look } = setup()
    await back(9)
    await look()
    await back(9)
    expect(registration.update).toHaveBeenCalledTimes(1)
    await back(1)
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

  test("a server that never answers: a tap on Update gives up after 10 seconds", async () => {
    const { registration, offers } = setup()
    const next = new FakeWorker()
    const found = registration.finds(next)
    await vi.advanceTimersByTimeAsync(20)
    await found
    registration.update.mockReturnValueOnce(new Promise(() => {}))
    server(false)
    const failed = vi.fn<(reason: Error) => void>()
    void offers[0]?.().catch(failed)
    await vi.advanceTimersByTimeAsync(9999)
    expect(failed).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(failed).toHaveBeenCalledTimes(1)
    expect(next.heard).toHaveLength(1)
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

// Its files are gone. It used to get the new version only when it needed one
// that it didn't have yet; the tabs beside it are here already now (DN-50).
describe("catchUp", () => {
  type Went = { fromLocation?: object; pathChanged: boolean }
  const toLocation = { href: "/leads?tab=new" }
  function window(first: FakeWorker | null, online = true) {
    const container = Object.assign(new EventTarget(), { controller: first })
    let go: (went: Went & { toLocation: { href: string } }) => void = () => {}
    const goes = vi.fn<() => void>()
    const navigate = vi.fn<(options: object) => Promise<void>>()
    const stop = catchUp(
      ENTRY,
      {
        subscribe: (_type, listener) => {
          go = listener
          return () => (go = () => {})
        },
        navigate,
      },
      container,
      { onLine: online },
      goes
    )
    return {
      navigate,
      goes,
      stop,
      /** To another screen; and what is left to do right after. */
      go: async (went: Went = { fromLocation: {}, pathChanged: true }) => {
        go({ ...went, toLocation })
        await Promise.resolve()
      },
      replacedBy: async (worker: FakeWorker) => {
        container.controller = worker
        container.dispatchEvent(new Event("controllerchange"))
        await answered()
      },
    }
  }

  test("left behind, it gets the new version at its next screen, not before", async () => {
    const { navigate, goes, go, replacedBy } = window(new FakeWorker())
    await go()
    await replacedBy(new FakeWorker(false))
    await go({ pathChanged: true })
    await go({ fromLocation: {}, pathChanged: false })
    expect(navigate).not.toHaveBeenCalled()
    expect(goes).not.toHaveBeenCalled()
    await go()
    expect(goes).toHaveBeenCalledOnce()
    // You were asked already whether to leave what you typed, and the entry
    // in the history is there.
    expect(navigate).toHaveBeenCalledExactlyOnceWith({
      href: "/leads?tab=new",
      reloadDocument: true,
      replace: true,
      ignoreBlocker: true,
    })
  })

  test("the new worker is this page's own, or its first: nothing to get", async () => {
    const current = window(new FakeWorker())
    await current.replacedBy(new FakeWorker(true))
    await current.go()
    const first = window(null)
    await first.replacedBy(new FakeWorker(false))
    await first.go()
    expect(current.navigate).not.toHaveBeenCalled()
    expect(first.navigate).not.toHaveBeenCalled()
    // The one after that is.
    await first.replacedBy(new FakeWorker(false))
    await first.go()
    expect(first.navigate).toHaveBeenCalledOnce()
  })

  // Nothing asked about them on the way: the sheet "Add a lead" (DN-100).
  test("words that come along to every screen: it waits until they are gone", async () => {
    let hasWords = true
    const forget = staysFor(() => hasWords, { onEveryScreen: true })
    const { navigate, goes, go, replacedBy } = window(new FakeWorker())
    await replacedBy(new FakeWorker(false))
    await go()
    await go()
    expect(goes).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    hasWords = false
    await go()
    expect(goes).toHaveBeenCalledOnce()
    expect(navigate).toHaveBeenCalledOnce()
    forget()
  })

  test("words of the screen you leave, which asked: it doesn't wait", async () => {
    const forget = staysFor(() => true)
    const { navigate, go, replacedBy } = window(new FakeWorker())
    await replacedBy(new FakeWorker(false))
    await go()
    expect(navigate).toHaveBeenCalledOnce()
    forget()
  })

  test("a screen that is gone holds nothing back", async () => {
    staysFor(() => true, { onEveryScreen: true })()
    const { navigate, go, replacedBy } = window(new FakeWorker())
    await replacedBy(new FakeWorker(false))
    await go()
    expect(navigate).toHaveBeenCalledOnce()
  })

  test("not without a connection, nor once it is stopped", async () => {
    const offline = window(new FakeWorker(), false)
    await offline.replacedBy(new FakeWorker(false))
    await offline.go()
    expect(offline.navigate).not.toHaveBeenCalled()
    const stopped = window(new FakeWorker())
    await stopped.replacedBy(new FakeWorker(false))
    stopped.stop()
    await stopped.go()
    expect(stopped.navigate).not.toHaveBeenCalled()
    const asked = new FakeWorker(false)
    await stopped.replacedBy(asked)
    expect(asked.heard).toEqual([])
  })

  test("a browser without workers has nothing to catch up with", () => {
    const subscribe = vi.fn<() => () => void>()
    const navigate = async () => {}
    catchUp(ENTRY, { subscribe, navigate }, undefined)()
    expect(subscribe).not.toHaveBeenCalled()
  })
})

describe("refresh", () => {
  afterEach(() => void vi.useRealTimers())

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
    /** What is on the screen, by its toast's id. */
    const shown = new Map<string, unknown>()
    const toasts = {
      add: ({ id, title }: { id?: string; title?: unknown }) => {
        said.push(title)
        const key = id ?? `toast-${said.length}`
        shown.set(key, title)
        return key
      },
      close: (id?: string) => void shown.delete(id ?? ""),
    }
    const answers = (router: ReturnType<typeof routerWith>) => {
      let answer: boolean | undefined
      void refresh(router, undefined, toasts).then((yes) => (answer = yes))
      return () => answer
    }
    const stop = startWatching(
      ENTRY,
      offer,
      { ready: Promise.resolve(registration) },
      fakePage()
    )
    await answered()
    const press = (router = routerWith()) => refresh(router, undefined, toasts)
    return { registration, offer, said, shown, stop, press, answers }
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

  test("while a new one downloads it says so; its offer takes over", async () => {
    const { registration, offer, said, press, stop } = await watching()
    const next = new FakeWorker()
    registration.update.mockImplementation(async () => {
      next.state = "installing"
      registration.installing = next
    })
    await press()
    expect(said).toEqual(["Getting a new version…"])
    await registration.finds(next)
    expect(offer).toHaveBeenCalledTimes(1)
    // Replaced by a newer one later: not a word about that.
    next.to("redundant")
    expect(said).toHaveLength(1)
    stop()
  })

  test("a download that fails says so, whenever it does", async () => {
    for (const when of ["later", "at once"]) {
      const { registration, said, press, stop } = await watching()
      const next = new FakeWorker()
      registration.update.mockImplementation(async () => {
        next.state = "installing"
        registration.installing = next
      })
      // Between the worker's answer and the page's next step.
      if (when === "at once")
        next.postMessage = (_message, ports) => {
          ports?.[0]?.postMessage(false)
          next.state = "redundant"
        }
      expect(await press()).toBe(false)
      if (when === "later") next.to("redundant")
      expect(said.at(-1)).toBe("Couldn't get the new version.")
      stop()
    }
  })

  test("the one downloading is this page's own version: up to date", async () => {
    const { registration, said, press, stop } = await watching()
    registration.update.mockImplementation(async () => {
      registration.installing = new FakeWorker(true)
    })
    expect(await press()).toBe(true)
    expect(said).toEqual([])
    stop()
  })

  test("a server that never answers: it gives up, and a late answer does nothing", async () => {
    const { registration, said, stop, answers } = await watching()
    vi.useFakeTimers()
    server(false)
    let late = () => {}
    registration.update.mockReturnValueOnce(
      new Promise((resolve) => (late = () => resolve(undefined)))
    )
    const router = routerWith()
    const answer = answers(router)
    await vi.advanceTimersByTimeAsync(9999)
    expect(answer()).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1)
    expect(answer()).toBe(false)
    late()
    await vi.advanceTimersByTimeAsync(20)
    expect(router.invalidate).not.toHaveBeenCalled()
    expect(said).toEqual(["Couldn't refresh. Are you online?"])
    stop()
  })

  test("a look that got lost, on a server that answers: the loaders run", async () => {
    const { registration, said, stop, answers } = await watching()
    vi.useFakeTimers()
    const asked = server(true)
    // Every later look joins the lost one.
    registration.update.mockReturnValue(new Promise(() => {}))
    for (let time = 1; time <= 2; time++) {
      const router = routerWith()
      const answer = answers(router)
      await vi.advanceTimersByTimeAsync(4999)
      expect(asked).toHaveBeenCalledTimes(time - 1)
      await vi.advanceTimersByTimeAsync(1)
      expect(answer()).toBe(true)
      expect(router.invalidate).toHaveBeenCalledTimes(1)
    }
    // Not from a cache, and not the whole file.
    expect(asked.mock.calls[0]).toEqual([
      "/sw.js",
      { method: "HEAD", cache: "no-store" },
    ])
    expect(said).toEqual([])
    stop()
  })

  test("a loader that never ends: the same", async () => {
    const { said, stop, answers } = await watching()
    vi.useFakeTimers()
    const router = routerWith()
    router.invalidate.mockReturnValueOnce(new Promise(() => {}))
    const answer = answers(router)
    await vi.advanceTimersByTimeAsync(11_000)
    expect(answer()).toBe(false)
    expect(said).toEqual(["Couldn't refresh. Are you online?"])
    stop()
  })

  test("a page that is gone leaves no look behind", async () => {
    const registration = new FakeRegistration()
    const container = { ready: Promise.resolve(registration) }
    startWatching(ENTRY, () => {}, container, fakePage())()
    await answered()
    const toasts = { add: () => "", close: () => {} }
    await refresh(routerWith(), undefined, toasts)
    expect(registration.update).not.toHaveBeenCalled()
  })

  // DN-44: the same toast with the same words again is neither seen nor read
  // out: the live region didn't change.
  test("failing twice says so twice, and one message shows", async () => {
    const { registration, said, shown, press, stop } = await watching()
    registration.update.mockRejectedValue(new TypeError("offline"))
    await press()
    const [first] = shown.keys()
    await press()
    expect(said).toHaveLength(2)
    expect(shown.size).toBe(1)
    expect(shown.has(first ?? "")).toBe(false)
    stop()
  })

  test("pressed again, the old message goes at once", async () => {
    const { registration, shown, press, stop } = await watching()
    registration.update.mockRejectedValueOnce(new TypeError("offline"))
    await press()
    expect([...shown.values()]).toEqual(["Couldn't refresh. Are you online?"])
    const again = press()
    expect(shown.size).toBe(0)
    expect(await again).toBe(true)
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
