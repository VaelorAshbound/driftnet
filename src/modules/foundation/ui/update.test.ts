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
  return { registration, offers, stop: () => stopped.abort(), back }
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
  test("a tap says it's at it, takes over, then reloads, once", async () => {
    const steps: unknown[] = []
    const toasts = {
      add: vi.fn<(options: object) => string>(() => "id"),
      update: (_id: string, options: object) => void steps.push(options),
    }
    offerUpdate(
      async () => {
        await Promise.resolve()
        steps.push("taken over")
      },
      toasts,
      {
        location: { reload: () => void steps.push("reload") },
      }
    )
    expect(steps).toEqual([])
    const [offer] = toasts.add.mock.calls[0] ?? []
    expect(offer).toMatchObject({
      id: "update",
      title: "A new version is ready",
      actionProps: { children: "Update" },
    })
    const { actionProps } = offer as { actionProps: { onClick(): void } }
    actionProps.onClick()
    await answered()
    expect(steps).toEqual([
      {
        title: "Updating…",
        type: "loading",
        actionProps: undefined,
        timeout: 0,
      },
      "taken over",
      "reload",
    ])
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
