import { afterEach, describe, expect, test, vi } from "vite-plus/test"

// DN-10: the service worker's settings (ADR 0002). Serwist itself is mocked:
// what matters here is what we ask of it. e2e/service-worker.spec.ts runs the
// real worker in the browser.
type Load = { request: { mode: string; url: string } }
type Match = (load: Load) => boolean
type Handler = (load: Load) => Promise<Response>
type Route = { match: Match; handler: Handler }
const created = vi.hoisted(() => ({
  options: undefined as unknown,
  listening: false,
  route: undefined as Route | undefined,
  order: [] as string[],
}))
vi.mock("serwist", () => ({
  Route: class {
    match: Match
    handler: Handler
    constructor(match: Match, handler: Handler) {
      this.match = match
      this.handler = handler
    }
  },
  Serwist: class {
    constructor(options: unknown) {
      created.options = options
    }
    registerRoute(route: Route) {
      created.route = route
    }
    addEventListeners() {
      created.listening = true
      created.order.push("serwist")
    }
  },
}))

type Listener = (event: Record<string, unknown>) => void

/** A worker global that records its listeners and what they ask for. */
function workerGlobal() {
  const listeners = new Map<string, Listener>()
  const shown: unknown[][] = []
  const opened: string[] = []
  const global = {
    __SW_MANIFEST: [],
    __SW_CACHE_ID: "driftnet-0a1b2c3d4e5f",
    location: { origin: "https://app.runtimedrift.dev" },
    registration: {
      scope: "https://app.runtimedrift.dev/",
      showNotification: async (...args: unknown[]) => {
        shown.push(args)
      },
    },
    clients: {
      matchAll: async () => [],
      openWindow: async (url: string) => {
        opened.push(url)
        return null
      },
    },
    addEventListener: (type: string, fn: Listener) => {
      listeners.set(type, fn)
      // Pages' messages reach every listener: their order doesn't matter.
      if (type !== "message") created.order.push(type)
    },
  }
  /** Fires one event and waits for what it handed to waitUntil(). */
  const fire = async (type: string, fields: Record<string, unknown>) => {
    let work: Promise<unknown> = Promise.resolve()
    listeners.get(type)?.({
      ...fields,
      waitUntil: (p: Promise<unknown>) => {
        work = p
      },
    })
    await work
  }
  return { global, shown, opened, fire, listeners }
}

afterEach(() => {
  created.order = []
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe("src/sw.ts", () => {
  test("precaches the build's list, leaves /api/ to the network, waits to take over", async () => {
    const list = [{ url: "/assets/a.js", revision: null }]
    vi.stubGlobal("self", { ...workerGlobal().global, __SW_MANIFEST: list })
    await import("./sw.ts")
    expect(created.options).toEqual({
      precacheEntries: list,
      precacheOptions: {
        // Per build: a new build's precache never reuses an old one's
        // entries (ADR 0002, "Security"). "-precache-" and the scope: what
        // Serwist's cleanup looks for.
        cacheName:
          "driftnet-0a1b2c3d4e5f-precache-https://app.runtimedrift.dev/",
        cleanupOutdatedCaches: true,
      },
      requestRules: [
        {
          condition: { urlPattern: { pathname: "/api/*" } },
          source: "network",
        },
      ],
      skipWaiting: false,
      clientsClaim: false,
      disableDevLogs: true,
    })
    expect(created.listening).toBe(true)
  })

  // e2e/offline.spec.ts does it for real.
  test("answers a page load only when the device says it is offline", async () => {
    const { global } = workerGlobal()
    const navigator = { onLine: true }
    vi.stubGlobal("self", { ...global, navigator })
    const opened = vi.fn<(name: string) => Promise<never>>(async () => {
      throw new Error("no cache here")
    })
    vi.stubGlobal("caches", { open: opened })
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch")
    })
    await import("./sw.ts")
    const url = "https://app.runtimedrift.dev/leads"
    const load = { request: { mode: "navigate", url } }
    const matches = () => created.route?.match(load)
    expect(matches()).toBe(false)
    navigator.onLine = false
    expect(matches()).toBe(true)
    expect(created.route?.match({ request: { mode: "cors", url } })).toBe(false)
    expect((await created.route?.handler(load))?.status).toBe(503)
    expect(opened).toHaveBeenCalledExactlyOnceWith(
      "driftnet-0a1b2c3d4e5f-precache-https://app.runtimedrift.dev/"
    )
  })

  test("an emergency page read offline: every cache and the worker go", async () => {
    const { global } = workerGlobal()
    const unregister = vi.fn<() => Promise<boolean>>(async () => true)
    const registration = { ...global.registration, unregister }
    vi.stubGlobal("self", { ...global, registration })
    const gone: string[] = []
    vi.stubGlobal("caches", {
      keys: async () => ["a", "b"],
      delete: async (name: string) => gone.push(name),
    })
    const headers = { "clear-site-data": '"cache", "storage"' }
    vi.stubGlobal("fetch", async () => new Response("", { headers }))
    await import("./sw.ts")
    const url = "https://app.runtimedrift.dev/"
    await created.route?.handler({ request: { mode: "navigate", url } })
    expect(gone).toEqual(["a", "b"])
    expect(unregister).toHaveBeenCalledOnce()
  })

  // DN-60: the browser gives a new worker its turn when this one has nothing
  // left to do.
  test("saves pages for offline only while no newer worker waits", async () => {
    const { global, fire } = workerGlobal()
    const registration = { ...global.registration, waiting: null as unknown }
    const entry = "/assets/a.js"
    vi.stubGlobal("self", {
      ...global,
      registration,
      __SW_MANIFEST: [{ url: entry, revision: null }],
    })
    const store = {
      keys: async () => [],
      match: async () => undefined,
      put: async () => {},
      delete: async () => true,
    }
    vi.stubGlobal("caches", { open: async () => store })
    const asked = vi.fn<(path: string) => Promise<Response>>(
      async () => new Response(entry)
    )
    vi.stubGlobal("fetch", asked)
    await import("./sw.ts")
    const save = () =>
      fire("message", {
        data: { type: "KEEP_PAGES", entry, paths: ["/", "/leads"] },
        ports: [],
      })
    await save()
    expect(asked.mock.calls.map(([path]) => path)).toEqual(["/", "/leads"])
    registration.waiting = {}
    await save()
    expect(asked).toHaveBeenCalledTimes(2)
  })

  test("listens for pushes and taps before Serwist adds its own", async () => {
    const worker = workerGlobal()
    vi.stubGlobal("self", worker.global)
    await import("./sw.ts")
    expect(created.order).toEqual(["push", "notificationclick", "serwist"])
  })

  test("answers a page that runs this build, and takes over from the old one", async () => {
    const worker = workerGlobal()
    const skipWaiting = vi.fn<() => Promise<void>>(async () => undefined)
    vi.stubGlobal("self", {
      ...worker.global,
      __SW_MANIFEST: [{ url: "/assets/a.js", revision: null }],
      clients: {
        ...worker.global.clients,
        matchAll: async () => [{ id: "asker" }],
      },
      skipWaiting,
    })
    await import("./sw.ts")
    const postMessage = vi.fn<(answer: boolean) => void>()
    const data = { type: "IS_THIS_YOURS", entry: "/assets/a.js" }
    await worker.fire("message", {
      data,
      ports: [{ postMessage }],
      source: { id: "asker" },
    })
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(true)
    expect(skipWaiting).toHaveBeenCalledTimes(1)
  })

  // Without waitUntil the browser may stop the worker before it has asked
  // which windows are open.
  test("answering a page hands its work to waitUntil", async () => {
    const worker = workerGlobal()
    vi.stubGlobal("self", worker.global)
    await import("./sw.ts")
    const waitUntil = vi.fn<(work: Promise<unknown>) => void>()
    const event = { data: null, ports: [], source: null, waitUntil }
    worker.listeners.get("message")?.(event)
    expect(waitUntil).toHaveBeenCalledExactlyOnceWith(expect.any(Promise))
  })

  test("a push shows its notification", async () => {
    const worker = workerGlobal()
    vi.stubGlobal("self", worker.global)
    await import("./sw.ts")
    const data = { json: () => ({ title: "T", body: "B", url: "/x" }) }
    await worker.fire("push", { data })
    expect(worker.shown).toEqual([
      [
        "T",
        {
          body: "B",
          icon: "/icons/icon-192.png",
          badge: "/icons/monochrome-512.png",
          lang: "en",
          data: { url: "/x" },
        },
      ],
    ])
  })

  test("a tap closes the notification and opens its page", async () => {
    const worker = workerGlobal()
    vi.stubGlobal("self", worker.global)
    await import("./sw.ts")
    const close = vi.fn<() => void>()
    await worker.fire("notificationclick", {
      notification: { data: { url: "/spike/push?from=push" }, close },
    })
    expect(close).toHaveBeenCalled()
    expect(worker.opened).toEqual([
      "https://app.runtimedrift.dev/spike/push?from=push",
    ])
  })

  // Without waitUntil the push event ends before the notification exists,
  // and Chrome shows its own "updated in the background" one instead.
  test("a push hands showing its notification to waitUntil", async () => {
    const worker = workerGlobal()
    const showing = Promise.resolve()
    const show = vi.fn<() => Promise<void>>(() => showing)
    worker.global.registration.showNotification = show
    vi.stubGlobal("self", worker.global)
    await import("./sw.ts")
    const waitUntil = vi.fn<(work: Promise<unknown>) => void>()
    worker.listeners.get("push")?.({ data: null, waitUntil })
    expect(show).toHaveBeenCalled()
    expect(waitUntil).toHaveBeenCalledWith(showing)
  })

  test("a tap hands opening the page to waitUntil", async () => {
    const worker = workerGlobal()
    vi.stubGlobal("self", worker.global)
    await import("./sw.ts")
    const waitUntil = vi.fn<(work: Promise<unknown>) => void>()
    worker.listeners.get("notificationclick")?.({
      notification: { data: { url: "/x" }, close: () => undefined },
      waitUntil,
    })
    expect(waitUntil).toHaveBeenCalledTimes(1)
    await waitUntil.mock.calls[0]?.[0]
    expect(worker.opened).toEqual(["https://app.runtimedrift.dev/x"])
  })
})
