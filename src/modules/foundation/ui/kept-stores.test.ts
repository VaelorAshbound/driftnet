import {
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
  vi,
} from "vite-plus/test"
import type { KeptMessage } from "#/lib/kept.ts"
import { keeper } from "#/sw-kept.ts"

// DN-26: the screens' stores with the kept answers and the worker's side, all
// real. Only the network, the cache and the window are made up.
const ENTRY = "/assets/index-1.js"
const ORIGIN = "https://app.example.test"

type Answer = () => Response | Promise<Response>
const answers = new Map<string, Answer>()
const lost: Answer = () => {
  throw new TypeError("Failed to fetch")
}
const json = (value: unknown) => Response.json({ json: value })
const no = (code: string, status: number) =>
  Response.json(
    { json: { defined: true, code, status, message: "", data: null } },
    { status }
  )
const settled = () => new Promise((resolve) => setTimeout(resolve, 10))

// It brings all of the toasts' parts with it. Read here once, or the first test
// that needs it pays for that out of its own five seconds.
beforeAll(async () => {
  await import("./update.ts")
}, 60_000)
beforeEach(() => vi.resetModules())
afterEach(() => {
  answers.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** `ready`: when the browser has a worker; by default at once. */
async function openApp(pathname: string, ready?: Promise<never>) {
  const held = new Map<string, Response>()
  const url = (of: RequestInfo | URL) =>
    new URL(of instanceof Request ? of.url : of, ORIGIN).href
  const worker = keeper({
    files: [ENTRY],
    ask: async () => new Response("", { status: 404 }),
    open: async () => ({
      match: async (of) => held.get(url(of))?.clone(),
      put: async (of, response) => void held.set(url(of), response),
      delete: async (of) => held.delete(url(of)),
      keys: async () => [...held.keys()].map((key) => new Request(key)),
    }),
  })
  const active = {
    postMessage: (data: KeptMessage, ports: MessagePort[]) =>
      void worker.hear({ data, ports }),
  }
  const serviceWorker = Object.assign(new EventTarget(), {
    ready: ready ?? Promise.resolve({ active }),
  })
  // The components read what kind of device this is.
  const kind = { userAgent: "", platform: "", maxTouchPoints: 0 }
  const navigator = { ...kind, onLine: true, serviceWorker }
  const document = Object.assign(new EventTarget(), {
    visibilityState: "visible" as const,
  })
  const location = {
    origin: ORIGIN,
    pathname,
    search: "",
    replace: vi.fn<(to: string | URL) => void>(),
  }
  const window = Object.assign(new EventTarget(), {
    navigator,
    document,
    location,
  })
  for (const [name, value] of Object.entries({ navigator, document, window }))
    vi.stubGlobal(name, value)
  vi.stubGlobal("fetch", async (of: RequestInfo | URL) => {
    const request = of instanceof Request ? of : { url: url(of) }
    const { pathname: asked } = new URL(request.url, ORIGIN)
    const name = asked.split("/foundation/")[1] ?? asked
    return (answers.get(name) ?? lost)()
  })
  const { kept } = await import("./kept.ts")
  const { connection } = await import("./connection.ts")
  kept.start(ENTRY, [], window as never)
  return {
    window,
    held,
    connection,
    lookAgain: () => document.dispatchEvent(new Event("visibilitychange")),
    disconnect: () => {
      navigator.onLine = false
      window.dispatchEvent(new Event("offline"))
    },
  }
}

const summary = (capCents: number, version: number) =>
  json({
    month: "2026-12",
    months: ["2026-12"],
    asOf: "2026-12-24T14:05:00Z",
    capCents,
    version,
    spentCents: 0,
    unknownCents: 0,
    heldCents: 0,
    heldCalls: 0,
    byService: [],
    byTask: [],
  })

function settings(publicName: string, version: number) {
  const none = { value: null, version: 0 }
  const value = {
    publicName,
    brand: "Larkhaven",
    portfolioUrl: "",
    teamUrl: "",
    signature: "",
  }
  return json({
    identity: { value, version },
    company: none,
    offers: none,
    goals: none,
    schedule: none,
    isLegalNameSet: false,
  })
}

async function openIdentity() {
  const { window, ...app } = await openApp("/more/settings/identity")
  const { sectionPage } = await import("./settings/section-page.ts")
  answers.set("settings/get", () => settings("Old", 1))
  const page = sectionPage("identity")
  page.watch(window)
  await vi.waitUntil(() => page.state().loaded)
  await settled()
  const name = "fields.publicName" as never
  return {
    ...app,
    page,
    type: (text: string) => page.form.setFieldValue(name, text as never),
    name: () => page.form.getFieldValue(name) as unknown,
  }
}

test("a cap another device changed, and then no connection: not saved", async () => {
  const { window } = await openApp("/more/costs")
  const { costsPage } = await import("./costs/costs-page.ts")
  answers.set("spend/summary", () => summary(6000, 1))
  const page = costsPage({ focused: () => "" })
  page.watch(window)
  await vi.waitUntil(() => page.state().view !== null)
  await settled()
  page.on.edit()
  answers.set("spend/setCap", () => no("CONFLICT", 409))
  answers.set("spend/summary", lost)
  page.on.submit({ preventDefault() {} })
  await vi.waitUntil(() => page.state().form?.error)
  expect(page.state().said).toBe("")
  expect(page.state().form?.error).toBe(
    "The cap changed on another device, and that didn’t load. Try again."
  )
})

test("settings another device changed, and then no connection: said so", async () => {
  const { page, type } = await openIdentity()
  type("Mine")
  answers.set("settings/update", () => no("CONFLICT", 409))
  answers.set("settings/get", lost)
  await page.save()
  expect(page.state().conflict).toBeNull()
  expect(page.state().said?.text).toBe(
    "This section changed on another device, and that didn’t load. Try again."
  )
})

test("what was asked for before a save never comes back after it", async () => {
  const { page, type, name, lookAgain, disconnect } = await openIdentity()
  let arrive: ((answer: Response) => void) | undefined
  answers.set(
    "settings/get",
    () =>
      new Promise((resolve) => {
        arrive = resolve
      })
  )
  lookAgain()
  await settled()
  type("New")
  answers.set("settings/update", () => json({ version: 2 }))
  await page.save()
  arrive?.(settings("Old", 1))
  await settled()
  answers.set("settings/get", lost)
  disconnect()
  await settled()
  expect(name()).toBe("New")
})

test("our server is back: said on a screen that keeps nothing too", async () => {
  const { window, connection } = await openApp("/more/costs")
  const { callApi } = await import("./rpc-call.ts")
  connection.subscribe(() => {})
  answers.set("spend/summary", () => summary(1, 1))
  await callApi((ours) => ours.spend.summary({}))
  await settled()
  answers.set("spend/summary", lost)
  await callApi((ours) => ours.spend.summary({}))
  expect(connection.state().is).toBe("silent")
  window.location.pathname = "/more/devices"
  answers.set("account/get", () => no("INTERNAL_SERVER_ERROR", 500))
  await callApi((ours) => ours.account.get())
  expect(connection.state().is).toBe("back")
})

test("jobs read from the device days later: with their own time", async () => {
  const { window, held, disconnect } = await openApp("/more/jobs")
  const { callApi } = await import("./rpc-call.ts")
  const { jobsPage } = await import("./jobs/jobs-page.ts")
  const counts = { needsYou: 0, unfinished: 0, quietForMs: 0, jobs: [] }
  answers.set("jobs/overview", () => json(counts))
  answers.set("jobs/list", () => json({ items: [], nextCursor: null }))
  const loadedAt = new Date("2026-12-20T14:05:00Z").getTime()
  vi.useFakeTimers({ toFake: ["Date"], now: loadedAt })
  const first = jobsPage({ isKept: true })
  const stop = first.watch(window)
  await vi.waitUntil(() => held.size === 2)
  expect(first.state().keptAt).toBeNull()
  stop()
  vi.setSystemTime(loadedAt + 4 * 24 * 60 * 60_000)
  answers.clear()
  disconnect()
  const later = jobsPage({ isKept: true })
  later.watch(window)
  await vi.waitUntil(() => later.state().runs !== null)
  // Waiting moves the clock on by moments.
  const age = (later.state().keptAt ?? 0) - loadedAt
  expect(Math.floor(age / 60_000)).toBe(0)
  expect(await callApi((ours) => ours.jobs.overview())).toMatchObject({
    kind: "done",
  })
})

test("signed out, says a call that keeps nothing: nothing is left", async () => {
  const { held } = await openApp("/more/devices")
  const { callApi } = await import("./rpc-call.ts")
  answers.set("settings/get", () => settings("Old", 1))
  await callApi((ours) => ours.settings.get())
  await vi.waitUntil(() => held.size > 0)
  answers.set("account/get", () => no("UNAUTHORIZED", 401))
  const answer = await callApi((ours) => ours.account.get())
  expect(answer.kind).toBe("signed-out")
  expect(held.size).toBe(0)
})

test("a schedule saved: the quiet hours from before it don't come back", async () => {
  const { page, type } = await openIdentity()
  const { callApi } = await import("./rpc-call.ts")
  answers.set("push/get", () => json({ quietHours: "22:00" }))
  expect((await callApi((ours) => ours.push.get({}))).kind).toBe("done")
  type("New")
  answers.set("settings/update", () => json({ version: 2 }))
  await page.save()
  answers.set("push/get", lost)
  expect((await callApi((ours) => ours.push.get({}))).kind).not.toBe("done")
})

test("a run opened from a list of days ago is as old as that list", async () => {
  await openApp("/more/jobs")
  const { jobsPage } = await import("./jobs/jobs-page.ts")
  const runId = "01890a5d-ac96-774b-bcce-b302099a8057"
  const keptAt = new Date("2026-12-20T14:05:00Z").getTime()
  const list = { ...jobsPage().state(), runs: [{ runId } as never], keptAt }
  const run = jobsPage({ runId, from: { state: () => list }, isKept: true })
  expect(run.state().keptAt).toBe(keptAt)
})

test("runs of days ago, though the overview is new: as old as they are", async () => {
  const { window, held } = await openApp("/more/jobs")
  const { jobsPage } = await import("./jobs/jobs-page.ts")
  const counts = { needsYou: 0, unfinished: 0, quietForMs: 0, jobs: [] }
  answers.set("jobs/overview", () => json(counts))
  answers.set("jobs/list", () => json({ items: [], nextCursor: null }))
  const stop = jobsPage({ isKept: true }).watch(window)
  await vi.waitUntil(() => held.size === 2)
  stop()
  answers.set("jobs/list", lost)
  answers.set("jobs/overview", async () => {
    await settled()
    return json(counts)
  })
  const later = jobsPage({ isKept: true })
  later.watch(window)
  await vi.waitUntil(() => later.state().runs !== null)
  expect(later.state().keptAt).toBeTypeOf("number")
})

/** The page of your account, and what it keeps on the device. */
async function openDevices(ready?: Promise<never>) {
  const app = await openApp("/more/devices", ready)
  const { callApi } = await import("./rpc-call.ts")
  const { accountPage } = await import("./devices/account-page.ts")
  const { devicesActions } = await import("./devices/devices.ts")
  answers.set("settings/get", () => settings("Old", 1))
  await callApi((ours) => ours.settings.get())
  answers.set("account/get", () =>
    json({ email: "owner@example.com", backupCodesLeft: 1, emailChange: null })
  )
  answers.set("session/list", () => json([]))
  answers.set("/api/auth/sign-out", () => Response.json({ success: true }))
  const page = accountPage()
  page.watch(app.window as never)
  await settled()
  return { ...app, page, actions: devicesActions(page) }
}

test("you sign out here: the device is empty before the page leaves", async () => {
  const { window, held, page, actions } = await openDevices()
  await vi.waitUntil(() => held.size > 0)
  const left: { held: number; busy: string | null }[] = []
  window.location.replace.mockImplementation(() => {
    left.push({ held: held.size, busy: page.state().busy })
  })
  const seen = new Set<string>()
  page.subscribe(() => {
    if (page.state().busy === null) seen.add(`idle, ${held.size} held`)
  })
  await actions.signOutHere()
  expect(left.map((one) => one.held)).toEqual([0])
  expect([...seen]).toEqual(["idle, 0 held"])
})

test("signed out from elsewhere: empty before the page leaves", async () => {
  const { window, held } = await openDevices()
  await vi.waitUntil(() => held.size > 0)
  const { watchSession } = await import("./session-watch.ts")
  const left: number[] = []
  window.location.replace.mockImplementation(() => void left.push(held.size))
  watchSession(window as never, async () => 401)
  await vi.waitUntil(() => left.length > 0)
  expect(left).toEqual([0])
})

// Never there: not registered, not installed yet, or gone since an emergency.
const never = new Promise<never>(() => {})
const SOON = { timeout: 2000 }

test("without a worker, signing out still leaves", async () => {
  const { window, actions } = await openDevices(never)
  void actions.signOutHere()
  await vi.waitUntil(() => window.location.replace.mock.calls.length > 0, SOON)
  expect(window.location.replace).toHaveBeenCalledOnce()
})

test("without a worker, a sign-out from elsewhere still leaves", async () => {
  const { window } = await openApp("/more/jobs", never)
  const { watchSession } = await import("./session-watch.ts")
  watchSession(window as never, async () => 401)
  await vi.waitUntil(() => window.location.replace.mock.calls.length > 0, SOON)
  expect(window.location.replace).toHaveBeenCalledOnce()
})

test("without a worker, a call still hears that you are signed out", async () => {
  await openApp("/more/devices", never)
  const { callApi } = await import("./rpc-call.ts")
  answers.set("account/get", () => no("UNAUTHORIZED", 401))
  let kind = ""
  void callApi((ours) => ours.account.get()).then((got) => (kind = got.kind))
  await vi.waitUntil(() => kind, SOON)
  expect(kind).toBe("signed-out")
})

test("Refresh got an answer: our server isn't silent any more", async () => {
  const { connection } = await openApp("/more/costs")
  const { refresh } = await import("./update.ts")
  connection.subscribe(() => {})
  connection.loaded("spend/summary", 1, true)
  expect(connection.state().is).toBe("silent")
  const router = {
    invalidate: async () => {},
    state: { matches: [] },
  }
  const toasts = { add: () => "", close: () => {} }
  await refresh(router as never, async () => null, toasts as never)
  expect(connection.state().is).toBe("back")
})
