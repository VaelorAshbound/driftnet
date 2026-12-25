import { eq } from "drizzle-orm"
import { describe, expect, test, vi } from "vite-plus/test"
import { FAILED, useJobsPage } from "#test/support/jobs-page.ts"
import { newId } from "#/lib/ids.ts"
import { jobRuns } from "../../schema.ts"
import { idOf, jobsPage, MORE, RUNS_TITLE, TRY_AGAIN } from "./jobs-page.ts"

// DN-21: what the Jobs pages do. What they say: words.test.ts.
const open = useJobsPage()

describe("the list", () => {
  test("comes with its counts, newest first", async () => {
    const { ids, list } = await open(FAILED, {}, { status: "queued" })
    const shown = await list()
    expect(shown.ids()).toEqual(ids)
    expect(shown.page.state().overview).toMatchObject({
      needsYou: 1,
      unfinished: 1,
    })
  })

  test("comes again when you come back to it, and keeps older ones", async () => {
    const { add, ids, list } = await open(...Array<object>(30).fill({}))
    const { page, comeBack, ids: seen } = await list()
    expect(seen()).toEqual(ids.slice(0, 25))
    await page.showMore()
    expect(seen()).toEqual(ids)
    expect(page.state().nextCursor).toBeNull()
    expect(page.state().focus).toEqual({ field: idOf.row(ids[25] ?? "") })
    const newest = await add()
    comeBack()
    await vi.waitUntil(() => seen()?.[0] === newest)
    expect(seen()).toEqual([newest, ...ids])
  })

  test("starts over when more came than fit: none may be missing unseen", async () => {
    const { add, list } = await open({})
    const { page, comeBack } = await list()
    for (let nth = 0; nth < 26; nth += 1) await add({}, -1 - nth)
    comeBack()
    await vi.waitUntil(() => page.state().runs?.length === 25)
    expect(page.state().nextCursor).not.toBeNull()
  })

  test("can be one job's, or only the failed ones, and all again", async () => {
    const { ids, list } = await open(FAILED, { jobId: "outreach.send" }, {})
    const { page, ids: seen } = await list()
    await page.show({ jobId: "outreach.send" })
    expect(seen()).toEqual([ids[1]])
    await page.show({ only: "needs-you" })
    expect(seen()).toEqual([])
    await page.clearFilter()
    expect(seen()).toEqual(ids)
    expect(page.state().focus).toEqual({ field: RUNS_TITLE })
  })

  test("an answer to the filter before is dropped", async () => {
    const { ids, list } = await open(FAILED, {})
    const { page, ids: seen } = await list()
    const first = page.show({ only: "unfinished" })
    await page.show({ only: "needs-you" })
    await first
    expect(seen()).toEqual([ids[0]])
    expect(page.state().stale).toBe(false)
  })
})

describe("while you look", () => {
  test("a run that isn't finished is asked for again, by itself", async () => {
    const { db, server, list } = await open({ status: "queued" })
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    const { page, host, comeBack } = await list()
    await db.update(jobRuns).set({ status: "done" })
    host.document.visibilityState = "hidden"
    const { asked } = server
    await vi.advanceTimersByTimeAsync(5_000)
    expect(server.asked).toBe(asked)
    host.document.visibilityState = "visible"
    comeBack()
    await vi.waitUntil(() => page.state().runs?.[0]?.status === "done")
    // Nothing moves now: the database may sleep.
    const after = server.asked
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    expect(server.asked).toBe(after)
  })

  test("the next job of the clock is looked for when it has started", async () => {
    const { add, list } = await open({})
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    const { ids } = await list()
    const newest = await add()
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 10 * 60_000)
    await vi.waitFor(() => expect(ids()?.[0]).toBe(newest))
  })

  test("new ones on top are counted when you are further down", async () => {
    const { add, list } = await open({})
    const { page, host, comeBack } = await list()
    host.scrollY = 900
    await add({}, -1)
    comeBack()
    await vi.waitUntil(() => page.state().unseen === 1)
    await add({}, -2)
    comeBack()
    await vi.waitUntil(() => page.state().unseen === 2)
    page.showNew()
    expect(host.scrollTo).toHaveBeenCalledWith({ top: 0 })
    expect(page.state()).toMatchObject({
      unseen: 0,
      focus: { field: RUNS_TITLE },
    })
  })

  test("scrolled up by hand, they have been seen", async () => {
    const { add, list } = await open({})
    const { page, host, comeBack } = await list()
    host.scrollY = 900
    await add()
    comeBack()
    await vi.waitUntil(() => page.state().unseen === 1)
    host.dispatchEvent(new Event("scroll"))
    expect(page.state().unseen).toBe(1)
    host.scrollY = 0
    host.dispatchEvent(new Event("scroll"))
    expect(page.state().unseen).toBe(0)
  })
})

describe("a failed run", () => {
  test("starts again, and stays in sight under Failed", async () => {
    const { ids, queue, list } = await open(FAILED)
    const { page } = await list()
    const [id = ""] = ids
    await page.show({ only: "needs-you" })
    const retrying = page.retry(id)
    expect(page.state().busy).toBe(idOf.retry(id))
    // One thing at a time.
    await page.dismiss(id, true)
    await retrying
    expect(queue).toHaveLength(1)
    expect(page.state()).toMatchObject({
      runs: [{ status: "queued", attempt: 0 }],
      overview: { needsYou: 0 },
      said: { text: "Look around is queued again." },
      focus: { field: idOf.row(id) },
      busy: null,
    })
  })

  test("is dismissed, and back", async () => {
    const { ids, list } = await open(FAILED)
    const { page } = await list()
    const [id = ""] = ids
    await page.show({ only: "needs-you" })
    await page.dismiss(id, true)
    expect(page.state()).toMatchObject({
      runs: [{ isDismissed: true }],
      said: { text: "Look around dismissed." },
    })
    await page.dismiss(id, false)
    expect(page.state()).toMatchObject({
      runs: [{ isDismissed: false }],
      said: { text: "Look around needs you again." },
    })
  })

  test("that another device started already says so, by that run", async () => {
    const { db, ids, list } = await open(FAILED)
    const { page } = await list()
    const [id = ""] = ids
    await page.show({ only: "needs-you" })
    await db.update(jobRuns).set({ status: "done" })
    await page.retry(id)
    expect(page.state()).toMatchObject({
      runs: [{ status: "done" }],
      said: {
        text: "This run already started again, from another device.",
        problem: { runId: id },
      },
    })
  })

  test("that is gone since says so", async () => {
    const { db, ids, list } = await open(FAILED, {})
    const { page } = await list()
    const [id = ""] = ids
    await db.delete(jobRuns).where(eq(jobRuns.id, id))
    await page.dismiss(id, true)
    expect(page.state().said?.text).toBe("This run isn’t kept any more.")
  })
})

describe("what goes wrong", () => {
  test("a list that didn't come can be asked for again", async () => {
    const { api, server, show } = await open({})
    server.works = false
    const { page } = show(jobsPage({ api }))
    await vi.waitUntil(() => page.state().failed)
    await page.tryAgain()
    expect(page.state().focus).toEqual({ field: TRY_AGAIN })
    server.works = true
    await page.tryAgain()
    expect(page.state()).toMatchObject({ failed: false })
    expect(page.state().runs).toHaveLength(1)
    expect(page.state().focus).toEqual({ field: RUNS_TITLE })
  })

  test("what is there stays, unless it answers another question", async () => {
    const { server, list } = await open({})
    const { page, comeBack } = await list()
    server.works = false
    const { asked } = server
    comeBack()
    await vi.waitUntil(() => server.asked === asked + 2)
    expect(page.state()).toMatchObject({ failed: false, runs: [{}] })
    await page.show({ only: "needs-you" })
    expect(page.state()).toMatchObject({ failed: true, runs: null })
  })

  test("older ones that didn't come: said at the end of the list", async () => {
    const { server, list } = await open(...Array<object>(26).fill({}))
    const { page } = await list()
    server.works = false
    const loading = page.showMore()
    expect(page.state().busy).toBe(MORE)
    await loading
    expect(page.state().said).toEqual({
      text: "That didn’t go through. Try again.",
      problem: { runId: null },
    })
    expect(page.state().runs).toHaveLength(25)
  })

  test("without a connection nothing starts, and it waits for one", async () => {
    const { api, ids, server, show } = await open(FAILED)
    const { page, connect } = show(jobsPage({ api }), false)
    await page.show({ only: "needs-you" })
    await page.retry(ids[0] ?? "")
    expect(server.asked).toBe(0)
    expect(page.state()).toMatchObject({ offline: true, only: "all" })
    connect(true)
    await vi.waitUntil(() => page.state().runs !== null)
  })

  test("without a connection what was kept is read, once", async () => {
    const { api, ids: all, server, show } = await open(FAILED)
    const { page, comeBack, ids } = show(jobsPage({ api, isKept: true }), false)
    await vi.waitUntil(() => page.state().runs !== null)
    expect(ids()).toEqual(all)
    const { asked } = server
    comeBack()
    await page.retry(all[0] ?? "")
    expect(server.asked).toBe(asked)
  })

  test("signed out since: to the sign-in page, and back here after", async () => {
    const { ids, server, list } = await open(FAILED)
    const { page, replace, comeBack } = await list()
    server.signedIn = false
    comeBack()
    const signIn = "/sign-in?next=%2Fmore%2Fjobs&why=signed-out"
    await vi.waitUntil(() => replace.mock.calls.length > 0)
    expect(replace).toHaveBeenCalledWith(signIn)
    await page.retry(ids[0] ?? "")
    expect(replace).toHaveBeenCalledTimes(2)
  })
})

describe("one run", () => {
  test("opened from the list is there at once, and comes again", async () => {
    const { api, db, ids, server, show, list } = await open({}, FAILED)
    const from = (await list()).page
    const { asked } = server
    const { page } = show(jobsPage({ api, runId: ids[1] ?? "", from }))
    expect(page.state()).toMatchObject({
      runs: [{ runId: ids[1], status: "failed" }],
      overview: { needsYou: 1 },
    })
    await vi.waitUntil(() => server.asked > asked)
    await db.update(jobRuns).set({ summary: "New" })
    await page.retry(ids[1] ?? "")
    expect(page.state()).toMatchObject({
      runs: [{ status: "queued", summary: "New" }],
      focus: { field: RUNS_TITLE },
    })
  })

  test.each([newId(), "no-id-at-all"])("%s isn't there", async (runId) => {
    const { api, show } = await open({})
    const { page } = show(jobsPage({ api, runId }))
    await vi.waitUntil(() => page.state().missing)
    expect(page.state()).toMatchObject({ runs: null, failed: false })
  })

  test("its id can be copied, where the browser lets us", async () => {
    const { api, ids } = await open({})
    const page = jobsPage({ api, runId: ids[0] ?? "" })
    const writeText = vi.fn<(text: string) => Promise<void>>(async () => {})
    await page.copy("the id", { writeText })
    expect(writeText).toHaveBeenCalledWith("the id")
    expect(page.state().said).toEqual({ text: "Run id copied." })
    writeText.mockRejectedValueOnce(new Error("not allowed"))
    await page.copy("the id", { writeText })
    expect(page.state().said).toEqual({
      text: "Couldn’t copy it. Select it instead.",
      problem: { runId: ids[0] },
    })
  })
})

test("what the buttons and fields do", async () => {
  const { ids, list } = await open(FAILED, { jobId: "outreach.send" })
  const { page, ids: seen } = await list()
  const drawn = vi.fn<() => void>()
  const stop = page.subscribe(drawn)
  const [id = ""] = ids
  const press = (value = "") => ({ currentTarget: { value } })
  const failed = () => page.state().runs?.[0]
  page.on.dismiss(press(id))
  await vi.waitUntil(() => failed()?.isDismissed && !page.state().busy)
  page.on.undo(press(id))
  await vi.waitUntil(() => !failed()?.isDismissed && !page.state().busy)
  page.on.retry(press(id))
  await vi.waitUntil(() => failed()?.status === "queued")
  page.on.job(press("outreach.send"))
  await vi.waitFor(() => expect(seen()).toEqual([ids[1]]))
  page.on.chip(press("needs-you"))
  await vi.waitFor(() => expect(seen()).toEqual([]))
  page.on.clearFilter()
  await vi.waitFor(() => expect(seen()).toEqual(ids))
  page.on.tryAgain()
  page.on.showMore()
  await vi.waitUntil(() => page.state().busy === null)
  const writeText = vi.fn<() => Promise<void>>(async () => {})
  vi.stubGlobal("navigator", { clipboard: { writeText } })
  page.on.copy(press(id))
  vi.unstubAllGlobals()
  expect(writeText).toHaveBeenCalledWith(id)
  stop()
  const { length } = drawn.mock.calls
  page.showNew()
  expect(drawn).toHaveBeenCalledTimes(length)
})

test("asked too often: it says when it may again", async () => {
  const { api, ids, show } = await open(FAILED)
  const page = jobsPage({
    runId: ids[0] ?? "",
    api: async (ask) => {
      const answer = await api(ask)
      const isRetry = page.state().busy !== null
      return isRetry ? { kind: "limited", seconds: 90 } : answer
    },
  })
  show(page)
  await vi.waitUntil(() => page.state().runs !== null)
  await page.retry(ids[0] ?? "")
  expect(page.state().said?.text).toBe(
    "Too many tries. Try again in 2 minutes."
  )
})

test("left while something is on its way, it doesn't go on asking", async () => {
  const { ids, server, list } = await open(FAILED, { status: "queued" })
  const { page, stop } = await list()
  const retrying = page.retry(ids[0] ?? "")
  stop()
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  await retrying
  const { asked } = server
  await vi.advanceTimersByTimeAsync(60_000)
  expect(server.asked).toBe(asked)
})

test("away from the page it asks nothing, and keeps the list for later", async () => {
  const { server, list } = await open({ status: "queued" })
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  const { page, stop } = await list()
  stop()
  const { asked } = server
  await vi.advanceTimersByTimeAsync(60_000)
  expect(server.asked).toBe(asked)
  expect(page.state()).toMatchObject({ runs: [{}], said: null, focus: null })
})

describe("how often it asks", () => {
  /** How many calls reach our server in a minute. */
  async function inAMinute(
    runs: Parameters<typeof open>,
    { ahead = 0, only = "all" as "all" | "needs-you" } = {}
  ) {
    const { server, list } = await open(...runs)
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    const now = Date.now.bind(Date)
    vi.spyOn(Date, "now").mockImplementation(() => now() + ahead)
    const { page } = await list()
    await page.show({ only })
    const { asked } = server
    for (let second = 0; second < 60; second += 1) {
      await vi.advanceTimersByTimeAsync(1000)
      // Our database answers in its own time.
      await new Promise((resolve) => setImmediate(resolve))
    }
    vi.restoreAllMocks()
    return server.asked - asked
  }
  const HOUR = 60 * 60_000
  const inHours = () => ({
    status: "queued" as const,
    attempt: 1,
    dueAt: new Date(Date.now() + 6 * HOUR),
  })

  test("for a run that starts now: every few seconds", async () => {
    expect(await inAMinute([{ status: "queued" }])).toBeGreaterThan(10)
  })

  test("for a run that waits for hours: when it is due", async () => {
    expect(await inAMinute([inHours()])).toBe(0)
  })

  test("also when that one isn't in the list you look at", async () => {
    const only = "needs-you"
    expect(await inAMinute([FAILED, inHours()], { only })).toBe(0)
  })

  test("whatever the device thinks the time is", async () => {
    const [ahead, behind] = [30 * HOUR, -HOUR]
    expect(await inAMinute([{}], { ahead })).toBe(0)
    const queued = { status: "queued" as const }
    expect(await inAMinute([queued], { ahead: behind })).toBeGreaterThan(10)
  })
})

test("far down the list, what isn't finished is brought up to date", async () => {
  const runs = Array.from({ length: 120 }, (_, nth) =>
    nth === 110 ? FAILED : {}
  )
  const { db, ids, server, list } = await open(...runs)
  const { page, comeBack, ids: seen } = await list()
  while (page.state().nextCursor) await page.showMore()
  const id = ids[110]
  if (!id) throw new Error("no run")
  await page.retry(id)
  await db.update(jobRuns).set({ status: "done" }).where(eq(jobRuns.id, id))
  const { asked } = server
  comeBack()
  await vi.waitUntil(() => server.asked >= asked + 2)
  const run = () => page.state().runs?.find(({ runId }) => runId === id)
  await vi.waitUntil(() => run()?.status === "done")
  expect(seen()).toEqual(ids)
})

test("when another device was faster, the focus goes to the run", async () => {
  const { db, ids, list } = await open(FAILED)
  const { page } = await list()
  await db.update(jobRuns).set({ status: "done" })
  await page.retry(ids[0] ?? "")
  expect(page.state().focus).toEqual({ field: idOf.row(ids[0] ?? "") })
})

test("left during a retry, nothing of it waits for you", async () => {
  const { ids, list } = await open(FAILED)
  const { page, stop } = await list()
  const retrying = page.retry(ids[0] ?? "")
  stop()
  await retrying
  expect(page.state()).toMatchObject({ said: null, focus: null, busy: null })
})
