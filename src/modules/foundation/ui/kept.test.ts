import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import type { KeptMessage } from "#/lib/kept.ts"
import { type ClientErrorReport, foundationContract } from "../contract.ts"
import { MODULE_IDS } from "../personal-data.ts"
import { KEPT, keptAnswers } from "./kept.ts"

// DN-26: what goes to the service worker, and when its answer counts. The
// worker's side: src/sw-kept.test.ts.
const ENTRY = "/assets/index-1.js"
const server = vi.fn<typeof fetch>()
beforeEach(() => {
  server.mockReset()
  vi.stubGlobal("fetch", server)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const lost = () => server.mockRejectedValueOnce(new TypeError("no network"))
const ok = (json: unknown = 1) =>
  server.mockResolvedValueOnce(Response.json({ json }))
const settled = () => new Promise((resolve) => setTimeout(resolve, 5))

function app(answer: (message: KeptMessage) => unknown = () => null) {
  const told: KeptMessage[] = []
  const active = {
    postMessage(message: KeptMessage, [port]: MessagePort[] = []) {
      told.push(message)
      port?.postMessage(answer(message))
    },
  }
  const container = Object.assign(new EventTarget(), {
    ready: Promise.resolve({ active: active as never }),
  })
  const loaded = vi.fn<(what: string, at: number, isKept: boolean) => void>()
  const answered = vi.fn<() => void>()
  const reports: ClientErrorReport[] = []
  const kept = keptAnswers({
    container,
    shown: { loaded, answered },
    report: async (one) => {
      reports.push(one)
      return undefined
    },
  })
  const call = (name: string, body = "{}") =>
    kept.load(
      new Request(`https://app.example.test/api/rpc/foundation/${name}`, {
        method: "POST",
        body,
      })
    )
  const page = Object.assign(new EventTarget(), {
    navigator: { onLine: true },
    location: { pathname: "/more/costs" },
  })
  const start = () =>
    kept.start(ENTRY, ["/", "/leads"], page as unknown as Window)
  const types = () => told.map(({ type }) => type)
  return {
    kept,
    call,
    told,
    types,
    loaded,
    answered,
    reports,
    container,
    page,
    start,
  }
}

test("only what is read and shown: no legal name, account or devices", () => {
  expect([...KEPT]).toEqual([
    "jobs/get",
    "jobs/list",
    "jobs/overview",
    "push/get",
    "settings/get",
    "spend/summary",
  ])
})

test("an answer is kept, by what was asked, and handed on whole", async () => {
  const { call, told, loaded, start } = app()
  start()
  ok({ spentCents: 5 })
  const response = await call("spend/summary", '{"month":"2026-11"}')
  expect(await response.json()).toEqual({ json: { spentCents: 5 } })
  await settled()
  expect(told).toContainEqual({
    type: "KEEP_ANSWER",
    entry: ENTRY,
    key: 'spend/summary?{"month":"2026-11"}',
    body: '{"json":{"spentCents":5}}',
    at: expect.any(Number),
  })
  expect(loaded).toHaveBeenCalledExactlyOnceWith(
    "spend/summary",
    expect.any(Number),
    false
  )
})

test("what is private isn't", async () => {
  const { call, types, start } = app()
  start()
  for (const name of ["legal/get", "account/get", "session/list"]) {
    ok()
    await call(name)
    lost()
    await expect(call(name)).rejects.toThrow("no network")
  }
  await settled()
  expect(types()).toEqual(["KEEP_PAGES"])
})

test("no connection: the kept one, and how old it is", async () => {
  const { call, loaded, start } = app((message) =>
    message.type === "GIVE_ANSWER"
      ? { body: `{"json":"${message.key}"}`, at: 7 }
      : null
  )
  start()
  lost()
  const response = await call("jobs/overview")
  expect(await response.json()).toEqual({ json: "jobs/overview?{}" })
  expect(loaded).toHaveBeenCalledExactlyOnceWith("jobs/overview", 7, true)
})

test("no connection and nothing kept: it fails as before", async () => {
  const { call, start } = app()
  start()
  lost()
  await expect(call("jobs/overview")).rejects.toThrow("no network")
})

test("another module keeps its own, and changes nobody else's", async () => {
  const { call, kept, told, start } = app()
  start()
  const ask = (name: string) =>
    kept.load(
      new Request(`https://app.example.test/api/rpc/garden/${name}`, {
        method: "POST",
        body: "{}",
      }),
      undefined,
      { id: "garden", kept: new Set(["plant/list"]) }
    )
  for (const get of [() => ask("plant/list"), () => call("jobs/list")]) {
    ok()
    await get()
  }
  ok()
  await ask("plant/water")
  await settled()
  expect(told.slice(1)).toEqual([
    expect.objectContaining({ key: "garden/plant/list?{}" }),
    expect.objectContaining({ key: "jobs/list?{}" }),
    { type: "DROP_ANSWERS", group: "garden" },
  ])
  lost()
  await expect(ask("plant/list")).rejects.toThrow("no network")
  lost()
  expect((await call("jobs/list")).ok).toBe(true)
  // Nor does foundation change anything of it.
  ok()
  await ask("plant/list")
  ok()
  await call("jobs/retry")
  lost()
  expect((await ask("plant/list")).ok).toBe(true)
})

test("a change counts for its module, also from a screen that keeps nothing", async () => {
  const { kept, told, start } = app()
  start()
  ok()
  await kept.load(
    new Request("https://app.example.test/api/rpc/garden/plant/water"),
    undefined,
    { id: "garden", kept: new Set() }
  )
  await settled()
  expect(told.slice(1)).toEqual([{ type: "DROP_ANSWERS", group: "garden" }])
})

test("no module has the name of one of foundation's groups", () => {
  const groups = Object.keys(foundationContract)
  expect(groups).toContain("jobs")
  expect(MODULE_IDS.filter((id) => groups.includes(id))).toEqual([])
})

test("a no of our server is no missing connection", async () => {
  const { call, types, start } = app()
  start()
  server.mockResolvedValueOnce(new Response("", { status: 500 }))
  expect((await call("jobs/overview")).status).toBe(500)
  await settled()
  expect(types()).toEqual(["KEEP_PAGES"])
})

test("something was changed: what was kept of it is old", async () => {
  const { call, told, container, start } = app()
  start()
  for (const name of ["spend/summary", "settings/get", "spend/setCap"]) {
    ok()
    await call(name)
  }
  await settled()
  expect(told.filter(({ type }) => type === "DROP_ANSWERS")).toEqual([
    { type: "DROP_ANSWERS", group: "spend" },
  ])
  // A worker that takes over starts empty: it gets what still counts.
  told.length = 0
  container.dispatchEvent(new Event("controllerchange"))
  await settled()
  expect(told).toEqual([
    { type: "KEEP_PAGES", entry: ENTRY, paths: ["/", "/leads"] },
    expect.objectContaining({ type: "KEEP_ANSWER", key: "settings/get?{}" }),
  ])
})

test("a no to a change, or a lost answer: what was there before is out", async () => {
  const { call, told, start } = app((message) =>
    message.type === "GIVE_ANSWER" ? { body: "old", at: 1 } : null
  )
  start()
  ok()
  await call("settings/get")
  server.mockResolvedValueOnce(new Response("", { status: 409 }))
  await call("settings/update")
  lost()
  await expect(call("settings/get")).rejects.toThrow("no network")
  expect(told).toContainEqual({ type: "DROP_ANSWERS", group: "settings" })
  // Asked again since, it counts again.
  ok("new")
  await call("settings/get")
  lost()
  expect(await (await call("settings/get")).json()).toEqual({ json: "new" })
  lost()
  await expect(call("legal/update")).rejects.toThrow("no network")
  lost()
  await expect(call("settings/get")).rejects.toThrow("no network")
})

test.each(["spend/setCap", "account/get"])(
  "an answer that was on its way during %s",
  async (other) => {
    const { call, told, start } = app()
    start()
    let arrive: ((answer: Response) => void) | undefined
    server.mockReturnValueOnce(
      new Promise((resolve) => {
        arrive = resolve
      })
    )
    const slow = call("spend/summary")
    await settled()
    const status = other === "account/get" ? 401 : 200
    server.mockResolvedValueOnce(new Response("", { status }))
    await call(other)
    arrive?.(Response.json({ json: "from before" }))
    expect(await (await slow).json()).toEqual({ json: "from before" })
    await settled()
    expect(told.map(({ type }) => type)).not.toContain("KEEP_ANSWER")
  }
)

test("cut off in the middle of an answer: the kept one", async () => {
  const { call, start } = app((message) =>
    message.type === "GIVE_ANSWER" ? { body: "1", at: 7 } : null
  )
  start()
  const cut = new ReadableStream({
    start: (stream) => stream.error(new TypeError("network error")),
  })
  server.mockResolvedValueOnce(new Response(cut))
  expect(await (await call("jobs/list")).json()).toBe(1)
})

test("our server answered, whatever it was asked and said", async () => {
  const { call, answered } = app()
  server.mockResolvedValueOnce(new Response("", { status: 500 }))
  await call("account/get")
  expect(answered).toHaveBeenCalledOnce()
})

test.each(["jobs/overview", "account/get", "settings/update"])(
  "signed out, says %s: all of it goes",
  async (name) => {
    const { call, types, start } = app()
    start()
    server.mockResolvedValueOnce(new Response("", { status: 401 }))
    await call(name)
    await settled()
    expect(types().at(0)).toBe("KEEP_PAGES")
    expect(types()).toContain("FORGET")
  }
)

test("signed out in another window: this one hands nothing on", async () => {
  const { call, told, container, start } = app()
  const stop = start()
  ok()
  await call("jobs/overview")
  await app().kept.forget()
  await settled()
  told.length = 0
  container.dispatchEvent(new Event("controllerchange"))
  await settled()
  expect(told.map(({ type }) => type)).toEqual(["KEEP_PAGES"])
  stop()
})

test("on the sign-in page all of it goes, and nothing is kept", async () => {
  const { types, page, start } = app()
  page.location.pathname = "/sign-in"
  start()()
  await settled()
  expect(types()).toEqual(["FORGET"])
})

test("answers that can't be kept are reported", async () => {
  const { call, reports, start } = app((message) =>
    message.type === "KEEP_ANSWER" ? "QuotaExceededError" : null
  )
  start()
  ok()
  await call("jobs/overview")
  await vi.waitUntil(() => reports.length > 0)
  expect(reports[0]?.message).toBe(
    "Service worker couldn't keep answers: QuotaExceededError"
  )
})

test("pages that can't be kept are reported", async () => {
  const { reports, start } = app(() => "QuotaExceededError")
  start()
  await vi.waitUntil(() => reports.length > 0)
  expect(reports).toEqual([
    {
      kind: "serviceworker",
      message: "Service worker couldn't keep pages: QuotaExceededError",
      route: "",
    },
  ])
})

test("opened offline: reported once there is a connection", async () => {
  const { reports, page, start } = app()
  page.navigator.onLine = false
  const stop = start()
  expect(reports).toEqual([])
  page.dispatchEvent(new Event("online"))
  page.dispatchEvent(new Event("online"))
  expect(reports).toEqual([
    {
      kind: "serviceworker",
      message: "Service worker opened a page offline",
      route: "/more/costs",
    },
  ])
  stop()
})

test("a browser without workers: as if this weren't here", async () => {
  const kept = keptAnswers({ container: undefined })
  ok()
  const request = new Request("https://app.example.test/api/rpc/foundation/a")
  expect((await kept.load(request)).status).toBe(200)
  await kept.keepPages(["/"])
  await kept.forget()
  expect(server).toHaveBeenCalledOnce()
})

test("changed before the page works: what came before that isn't kept", async () => {
  const { call, types, start } = app()
  ok()
  await call("spend/summary")
  ok()
  await call("spend/setCap")
  start()
  await settled()
  expect(types()).toContain("KEEP_PAGES")
  expect(types()).not.toContain("KEEP_ANSWER")
})

test("saved settings: the worker drops the quiet hours too", async () => {
  const { call, told, start } = app()
  start()
  ok()
  await call("settings/update")
  await settled()
  expect(told).toContainEqual({ type: "DROP_ANSWERS", group: "settings" })
  expect(told).toContainEqual({ type: "DROP_ANSWERS", group: "push" })
})

test("a 401 comes back once the device is empty, not before", async () => {
  let isEmpty: ((answer: null) => void) | undefined
  const { call, container } = app()
  const active = {
    postMessage: (_: KeptMessage, [port]: MessagePort[]) => {
      isEmpty = (answer) => port?.postMessage(answer)
    },
  }
  container.ready = Promise.resolve({ active: active as never })
  server.mockResolvedValueOnce(new Response("", { status: 401 }))
  let isBack = false
  const back = call("account/get").then(() => (isBack = true))
  await vi.waitUntil(() => isEmpty)
  await settled()
  expect(isBack).toBe(false)
  isEmpty?.(null)
  expect(await back).toBe(true)
})

test("a worker that needs a while says what it couldn't keep", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  let refuse: ((name: string) => void) | undefined
  const { call, container, reports, start } = app()
  const active = {
    postMessage: ({ type }: KeptMessage, [port]: MessagePort[] = []) => {
      if (type === "KEEP_ANSWER") refuse = (name) => port?.postMessage(name)
    },
  }
  container.ready = Promise.resolve({ active: active as never })
  start()
  ok()
  await call("spend/summary")
  await vi.waitUntil(() => refuse)
  await vi.advanceTimersByTimeAsync(30_000)
  refuse?.("QuotaExceededError")
  await vi.waitUntil(() => reports.length > 0)
  expect(reports[0]?.message).toBe(
    "Service worker couldn't keep answers: QuotaExceededError"
  )
})
