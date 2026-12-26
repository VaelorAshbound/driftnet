import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { HOLDS_DATA, type KeptMessage } from "#/lib/kept.ts"
import { answerNavigation, keeper, KEPT_MS, notKept } from "./sw-kept.ts"

// DN-26 (ADR 0013). The real worker, offline: e2e/offline.spec.ts.
const ORIGIN = "https://app.example.test"
const ENTRY = "/assets/index-1.js"
const NOW = new Date("2026-12-24T14:05:00Z")
beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: NOW }))
afterEach(() => void vi.useRealTimers())

/** A Cache, as far as it is used: in the order things came. */
function newStore() {
  const held = new Map<string, Response>()
  const url = (of: RequestInfo | URL) =>
    new URL(of instanceof Request ? of.url : of, ORIGIN).href
  return {
    held,
    match: async (of: RequestInfo | URL) => held.get(url(of))?.clone(),
    put: async (of: RequestInfo | URL, response: Response) => {
      held.delete(url(of))
      held.set(url(of), response)
    },
    delete: async (of: RequestInfo | URL) => held.delete(url(of)),
    keys: async () => [...held.keys()].map((key) => new Request(key)),
  }
}

const html = (entry = ENTRY) =>
  new Response(`<script src="${entry}"></script>`, {
    headers: { "content-security-policy": "script-src 'nonce-1'" },
  })

function newKeeper(answer: (path: string) => Response = () => html()) {
  const store = newStore()
  store.held.set(`${ORIGIN}${ENTRY}`, new Response("the app's own file"))
  const asked: string[] = []
  const kept = keeper({
    open: async () => store,
    files: [{ url: ENTRY }, "/favicon.svg"],
    ask: async (path) => {
      asked.push(path)
      return answer(path)
    },
  })
  const say = async (message: KeptMessage | null) => {
    const answers: unknown[] = []
    await kept.hear({
      data: message,
      ports: [{ postMessage: (one) => answers.push(one) }],
    })
    return answers
  }
  const pages = (...paths: string[]) =>
    say({ type: "KEEP_PAGES", entry: ENTRY, paths })
  const keep = (key: string, body = "{}", at = Date.now()) =>
    say({ type: "KEEP_ANSWER", entry: ENTRY, key, body, at })
  const give = async (key: string, entry = ENTRY) =>
    (await say({ type: "GIVE_ANSWER", entry, key }))[0]
  const page = (path: string) => kept.page(`${ORIGIN}${path}`)
  return { store, asked, say, pages, keep, give, page }
}

describe("answers", () => {
  test("the last one, and when it came", async () => {
    const { keep, give } = newKeeper()
    await keep("jobs/list?1", "old")
    vi.setSystemTime(NOW.getTime() + 1000)
    await keep("jobs/list?1", "new")
    expect(await give("jobs/list?1")).toEqual({
      body: "new",
      at: NOW.getTime() + 1000,
    })
    expect(await give("jobs/list?2")).toBeNull()
  })

  test("not to or from a page of another build", async () => {
    const { store, say, keep, give } = newKeeper()
    const entry = "/assets/index-2.js"
    expect(
      await say({ type: "KEEP_ANSWER", entry, key: "a", body: "", at: 1 })
    ).toEqual([null])
    expect(store.held.size).toBe(1)
    await keep("a")
    expect(await give("a", entry)).toBeNull()
  })

  test("no longer than a sign-in lasts", async () => {
    const { keep, give } = newKeeper()
    await keep("a")
    vi.setSystemTime(NOW.getTime() + KEPT_MS - 1)
    expect(await give("a")).not.toBeNull()
    vi.setSystemTime(NOW.getTime() + KEPT_MS)
    expect(await give("a")).toBeNull()
  })

  test("with its own time when it is handed on later, never a coming one", async () => {
    const { keep, give } = newKeeper()
    await keep("a", "", 5)
    expect(await give("a")).toBeNull()
    const earlier = NOW.getTime() - 1000
    await keep("a", "", earlier)
    expect(await give("a")).toEqual({ body: "", at: earlier })
    await keep("a", "", NOW.getTime() + 1000)
    expect(await give("a")).toEqual({ body: "", at: NOW.getTime() })
  })

  test("too old: gone from the device the next time the app runs", async () => {
    const { keep, pages, store } = newKeeper()
    await keep("a", "", 5)
    expect(store.held.size).toBe(2)
    await pages()
    expect(store.held.size).toBe(1)
  })

  test("what was asked can't be read in its address", async () => {
    const { keep, give, store } = newKeeper()
    await keep('push/get?{"endpoint":"https://push.example/secret"}', "mine")
    expect([...store.held.keys()].join(" ")).not.toContain("secret")
    expect(
      await give('push/get?{"endpoint":"https://push.example/other"}')
    ).toBeNull()
  })

  test("one after the other, also when they are asked for at once", async () => {
    const { keep, give, say } = newKeeper()
    const all = [
      keep("spend/summary", "old"),
      say({ type: "DROP_ANSWERS", group: "spend" }),
      give("spend/summary"),
      keep("spend/summary", "new"),
      give("spend/summary"),
    ]
    const [, , dropped, , now] = await Promise.all(all)
    expect(dropped).toBeNull()
    expect(now).toMatchObject({ body: "new" })
  })

  test("a full device is told", async () => {
    const { keep, give, store } = newKeeper()
    store.put = async () => {
      throw new DOMException("full", "QuotaExceededError")
    }
    expect(await keep("a")).toEqual(["QuotaExceededError"])
    // What comes after it still has its turn.
    expect(await give("a")).toBeNull()
  })

  test("the last 40, and none that is huge", async () => {
    const { keep, give, pages, page } = newKeeper()
    await pages("/")
    for (let nth = 1; nth <= 41; nth++) await keep(`${nth}`)
    expect(await give("1")).toBeNull()
    expect(await give("2")).not.toBeNull()
    expect(await page("/")).toBeDefined()
    await keep("huge", "x".repeat(1_000_001))
    expect(await give("huge")).toBeNull()
  })

  test("what was changed goes, and the rest stays", async () => {
    const { keep, give, say } = newKeeper()
    await keep("spend/summary?{}")
    await keep("settings/get?")
    await say({ type: "DROP_ANSWERS", group: "spend" })
    expect(await give("spend/summary?{}")).toBeNull()
    expect(await give("settings/get?")).not.toBeNull()
  })

  test("anything else is nothing to it", async () => {
    const { say, store } = newKeeper()
    expect(await say(null)).toEqual([])
    expect(await say({ type: "SKIP_WAITING" } as never)).toEqual([])
    expect(store.held.size).toBe(1)
  })
})

describe("pages", () => {
  test("as they came, with their own policy, whatever the query", async () => {
    const { pages, page } = newKeeper()
    expect(await pages("/", "/more/costs")).toEqual([null])
    const kept = await page("/more/costs?from=here")
    expect(await kept?.text()).toContain(ENTRY)
    expect(kept?.headers.get("content-security-policy")).toBe(
      "script-src 'nonce-1'"
    )
    expect(await page("/leads")).toBeUndefined()
  })

  test("asked for once a day", async () => {
    const { pages, asked } = newKeeper()
    await pages("/", "/leads")
    await pages("/", "/deals")
    expect(asked).toEqual(["/", "/leads", "/deals"])
    vi.setSystemTime(NOW.getTime() + 24 * 60 * 60_000)
    await pages("/")
    expect(asked).toHaveLength(4)
  })

  test.each([
    ["signed out", () => new Response(null, { status: 401 })],
    ["not there", () => new Response(ENTRY, { status: 404 })],
    ["of the next build", () => html("/assets/index-2.js")],
    [
      "led elsewhere",
      () => Object.defineProperty(html(), "redirected", { value: true }),
    ],
  ])("not one that is %s", async (_, answer) => {
    const { pages, page } = newKeeper(answer)
    expect(await pages("/")).toEqual([null])
    expect(await page("/")).toBeUndefined()
  })

  test("never one that somebody's data came with", async () => {
    const { store, pages, page } = newKeeper((path) => {
      const answer = html()
      if (path === "/leads") answer.headers.set(HOLDS_DATA, "leads")
      return answer
    })
    await pages("/leads", "/jobs")
    expect(await page("/leads")).toBeUndefined()
    expect([...store.held.keys()].join(" ")).not.toContain("leads")
    expect(await page("/jobs")).toBeDefined()
  })

  test("never one that is open to anyone", async () => {
    const { pages, asked } = newKeeper()
    await pages("/sign-in", "/reset-password")
    expect(asked).toEqual([])
  })

  test.each([
    [new TypeError("Failed to fetch"), null],
    [new DOMException("full", "QuotaExceededError"), "QuotaExceededError"],
  ])(
    "what went wrong is told, no connection is not: %o",
    async (error, told) => {
      const { pages } = newKeeper(() => {
        throw error
      })
      expect(await pages("/")).toEqual([told])
    }
  )
})

test("signed out: all of it goes, also what is on its way, not the app", async () => {
  let arrive: (() => void) | undefined
  const store = newStore()
  store.held.set(`${ORIGIN}${ENTRY}`, new Response(""))
  const kept = keeper({
    open: async () => store,
    files: [ENTRY],
    ask: () =>
      new Promise((resolve) => {
        arrive = () => resolve(html())
      }),
  })
  const hear = (data: KeptMessage) => kept.hear({ data, ports: [] })
  await hear({
    type: "KEEP_ANSWER",
    entry: ENTRY,
    key: "a",
    body: "",
    at: Date.now(),
  })
  expect(store.held.size).toBe(2)
  const late = hear({ type: "KEEP_PAGES", entry: ENTRY, paths: ["/"] })
  await vi.waitUntil(() => arrive)
  await hear({ type: "FORGET" })
  arrive?.()
  await late
  expect([...store.held.keys()]).toEqual([`${ORIGIN}${ENTRY}`])
})

describe("a page load", () => {
  const request = new Request(`${ORIGIN}/leads`)
  const offline = async () => {
    throw new TypeError("Failed to fetch")
  }
  const deps = () => ({
    page: vi.fn<(url: string) => Promise<Response | undefined>>(
      async () => new Response("kept")
    ),
    clear: vi.fn<() => Promise<void>>(async () => {}),
  })

  test("from the network, even one that says no", async () => {
    const { page, clear } = deps()
    const no = new Response("no", { status: 500 })
    const load = async () => no
    expect(await answerNavigation(request, { page, clear, load })).toBe(no)
    expect(page).not.toHaveBeenCalled()
    expect(clear).not.toHaveBeenCalled()
  })

  test("an emergency deploy's page: everything goes first", async () => {
    const { page, clear } = deps()
    const headers = { "clear-site-data": '"cache", "storage"' }
    const load = async () => new Response("", { headers })
    await answerNavigation(request, { page, clear, load })
    expect(clear).toHaveBeenCalledOnce()
  })

  test("an emergency page arrives, whatever can't be deleted", async () => {
    const { page } = deps()
    const headers = { "clear-site-data": '"cache", "storage"' }
    const load = async () => new Response("the fix", { headers })
    const answer = await answerNavigation(request, {
      page,
      clear: offline,
      load,
    })
    expect(await answer.text()).toBe("the fix")
  })

  test("without a network: the one that was kept", async () => {
    const { page, clear } = deps()
    const answer = await answerNavigation(request, {
      page,
      clear,
      load: offline,
    })
    expect(await answer.text()).toBe("kept")
    expect(page).toHaveBeenCalledExactlyOnceWith(`${ORIGIN}/leads`)
  })

  test("nothing kept, or a broken cache: a page that says so", async () => {
    const { clear } = deps()
    for (const page of [async () => undefined, offline]) {
      const answer = await answerNavigation(request, {
        page,
        clear,
        load: offline,
      })
      expect(answer.status).toBe(503)
      expect(await answer.text()).toContain("You’re offline")
    }
  })

  test("that page runs nothing, and its style only with its own nonce", async () => {
    const answer = notKept()
    const csp = answer.headers.get("content-security-policy") ?? ""
    const nonce = /style-src 'nonce-([^']+)'/.exec(csp)?.[1]
    expect(csp).toMatch(/^default-src 'none'; style-src 'nonce-/)
    expect(await answer.text()).toContain(`<style nonce="${nonce}">`)
    expect(notKept().headers.get("content-security-policy")).not.toBe(csp)
  })
})

// DN-60: the browser lets a new worker take over only when this one has
// nothing left to do, the emergency one too.
test("a new version is waiting: no more pages are kept, only the one at hand", async () => {
  const store = newStore()
  const asked: string[] = []
  let isWaiting = false
  const kept = keeper({
    open: async () => store,
    files: [ENTRY],
    ask: async (path) => {
      asked.push(path)
      isWaiting = path === "/leads"
      return html()
    },
    isReplaced: () => isWaiting,
  })
  const answers: unknown[] = []
  await kept.hear({
    data: { type: "KEEP_PAGES", entry: ENTRY, paths: ["/", "/leads", "/more"] },
    ports: [{ postMessage: (one) => answers.push(one) }],
  })
  expect(asked).toEqual(["/", "/leads"])
  expect(store.held.size).toBe(2)
  expect(answers).toEqual([null])
})

test("a page that hangs is given up after ten seconds, and is nothing to report", async () => {
  const limit = vi
    .spyOn(AbortSignal, "timeout")
    .mockReturnValue(
      AbortSignal.abort(new DOMException("too late", "TimeoutError"))
    )
  const ask = vi.fn<typeof fetch>(async (_path, init) => {
    init?.signal?.throwIfAborted()
    return html()
  })
  vi.stubGlobal("fetch", ask)
  const store = newStore()
  const kept = keeper({ open: async () => store, files: [ENTRY] })
  const answers: unknown[] = []
  await kept.hear({
    data: { type: "KEEP_PAGES", entry: ENTRY, paths: ["/"] },
    ports: [{ postMessage: (one) => answers.push(one) }],
  })
  expect(limit).toHaveBeenCalledWith(10_000)
  expect(ask).toHaveBeenCalledOnce()
  expect(answers).toEqual([null])
  expect(store.held.size).toBe(0)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
