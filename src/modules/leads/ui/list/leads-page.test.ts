import { describe, expect, test, vi } from "vite-plus/test"
import { afterEach, beforeEach } from "vite-plus/test"
import { useLeadsPage } from "#test/support/leads-page.ts"
import { readFirstLeads } from "../../list/first.ts"
import { leads } from "../../schema.ts"
import {
  END,
  LIST,
  MORE,
  rowOf,
  SEARCH,
  TRY_AGAIN,
  TYPING_MS,
} from "./leads-page.ts"

// DN-69: what the Leads tab does. What it says: words.test.ts; how it looks:
// lead-list.browser.test.tsx.
const open = useLeadsPage()
const many = (count: number) => Array<object>(count).fill({})

describe("a view", () => {
  test("comes newest first, with the counts of all five", async () => {
    const { ids, page, show, seen } = await open({}, {}, { status: "saved" })
    await show()
    expect(seen()).toEqual(ids.slice(0, 2))
    expect(page.state().overview?.counts).toEqual({
      new: 2,
      saved: 1,
      "in-contact": 0,
      closed: 0,
      dismissed: 0,
    })
  })

  test("another one: the rows stay, pale, until it is here", async () => {
    const { ids, page, server, show, seen, settled } = await open(
      {},
      { status: "saved" }
    )
    await show()
    server.asked.length = 0
    void page.open({ view: "saved", sourceId: "", words: "" })
    expect(page.state()).toMatchObject({ view: "saved", stale: true })
    expect(seen()).toEqual(ids.slice(0, 1))
    await settled()
    expect(seen()).toEqual(ids.slice(1))
    // The counts are here already.
    expect(server.asked).toEqual(["lead.list"])
  })

  test("opened again with another question, it shows nothing old", async () => {
    const { page, show } = await open({}, { status: "saved" })
    const leave = await show()
    leave()
    void page.open({ view: "saved", sourceId: "", words: "" })
    expect(page.state()).toMatchObject({ rows: null, stale: false })
  })

  test("the same question isn't asked twice", async () => {
    const { page, server, show } = await open({})
    await show()
    server.asked.length = 0
    await page.open({ view: "new", sourceId: "", words: "" })
    expect(server.asked).toEqual([])
  })

  test("an answer to the question before is dropped", async () => {
    const { ids, page, server, show, seen } = await open(
      {},
      { status: "saved" }
    )
    await show()
    let answer = () => {}
    const slow = new Promise<void>((done) => (answer = done))
    server.wait = () => slow
    const first = page.open({ view: "closed", sourceId: "", words: "" })
    server.wait = () => undefined
    const second = page.open({ view: "saved", sourceId: "", words: "" })
    await second
    answer()
    await first
    expect(seen()).toEqual(ids.slice(1))
    expect(page.state().stale).toBe(false)
  })

  test("of one source", async () => {
    const { ids, show, seen } = await open({}, { source: 1 })
    await show({ sourceId: "sources-jobs.board" })
    expect(seen()).toEqual(ids.slice(1))
  })
})

describe("brought by the page", () => {
  const NEW = { view: "new", sourceId: "" } as const
  /** Since the page was asked for. */
  const pageIs = (seconds: number) =>
    vi.spyOn(performance, "now").mockReturnValue(seconds * 1000)
  beforeEach(() => void pageIs(1))
  afterEach(() => void vi.restoreAllMocks())

  test("they are there at once, and nothing is asked", async () => {
    const { db, ids, page, server, watch } = await open(...many(27))
    page.begin(await readFirstLeads({ db, sources: [] }, NEW))
    watch()
    expect(page.state().rows).toHaveLength(25)
    expect(page.state().overview?.counts.new).toBe(27)
    expect(page.state().at).toBeGreaterThan(0)
    expect(server.asked).toEqual([])
    // From here on it is the list it always was.
    await page.showMore()
    expect(page.state().rows?.map(({ leadId }) => leadId)).toEqual(ids)
  })

  test("left before they were drawn, and back minutes later: shown, and asked for", async () => {
    const { add, db, page, server, watch } = await open({})
    const first = await readFirstLeads({ db, sources: [] }, NEW)
    await add()
    pageIs(240)
    page.begin(first)
    expect(page.state().rows).toHaveLength(1)
    watch()
    await vi.waitUntil(() => page.state().rows?.length === 2)
    expect(server.asked).toContain("lead.list")
  })

  test("the next look asks", async () => {
    const { add, db, page, server, watch, comeBack } = await open({})
    page.begin(await readFirstLeads({ db, sources: [] }, NEW))
    watch()
    await add()
    comeBack()
    await vi.waitUntil(() => page.state().rows?.length === 2)
    expect(server.asked).toContain("lead.list")
  })

  test("opened where nobody looks: asked when you come to it", async () => {
    const { db, host, page, server, watch, comeBack } = await open({})
    host.document.visibilityState = "hidden"
    page.begin(await readFirstLeads({ db, sources: [] }, NEW))
    watch()
    host.document.visibilityState = "visible"
    comeBack()
    await vi.waitUntil(() => server.answered === 2)
    expect(server.asked).toContain("lead.list")
  })

  test("after a reload the words of the search are asked for", async () => {
    const { db, page, watch, settled } = await open(
      { name: "Lark" },
      { name: "Beacon" }
    )
    page.begin(await readFirstLeads({ db, sources: [] }, NEW))
    void page.open({ ...NEW, words: "lark" })
    watch()
    await settled()
    expect(page.state().rows?.map(({ name }) => name)).toEqual(["Lark"])
  })

  test("what the list has already is newer", async () => {
    const { add, db, page, show, seen } = await open({})
    const first = await readFirstLeads({ db, sources: [] }, NEW)
    await add()
    await show()
    page.begin(first)
    expect(seen()).toHaveLength(2)
  })

  // The router shows what the page brought once more on the way back.
  describe("back from another view that didn't load", () => {
    async function back() {
      const all = await open({ name: "Saved one", status: "saved" }, {})
      const { db, page, server, watch } = all
      const first = await readFirstLeads({ db, sources: [] }, NEW)
      page.begin(first)
      watch()
      server.works = false
      await page.open({ ...NEW, view: "saved", words: "" })
      expect(page.state().failed).toBeTruthy()
      server.works = true
      return { ...all, first }
    }

    test("the list is asked for, not taken from the page", async () => {
      const { add, first, page, seen } = await back()
      const leadId = await add()
      page.begin(first)
      await page.open({ ...NEW, words: "" })
      expect(seen()).toContain(leadId)
    })

    test("while that one is tried again: its leads don't come under this one", async () => {
      const { first, ids, page, seen, settled } = await back()
      const trying = page.tryAgain()
      page.begin(first)
      const opening = page.open({ ...NEW, words: "" })
      await Promise.all([trying, opening])
      await settled()
      expect(page.state().view).toBe("new")
      expect(seen()).toEqual(ids.slice(1))
    })
  })
})

describe("page after page", () => {
  test("nobody is lost and nobody comes twice while new ones arrive", async () => {
    const { add, ids, page, show, seen } = await open(...many(60))
    await show()
    expect(seen()).toEqual(ids.slice(0, 25))
    await add({}, -1)
    await page.showMore()
    await add({}, -2)
    await page.showMore()
    expect(seen()).toEqual(ids)
    expect(page.state()).toMatchObject({ nextCursor: null, more: "idle" })
    await page.showMore()
    expect(seen()).toHaveLength(60)
  })

  test("coming back keeps the older ones, and has the new one on top", async () => {
    const { add, ids, page, show, seen, comeBack } = await open(...many(30))
    await show()
    await page.showMore()
    const newest = await add()
    comeBack()
    await vi.waitUntil(() => seen()?.[0] === newest)
    expect(seen()).toEqual([newest, ...ids])
    expect(page.state().nextCursor).toBeNull()
  })

  test("starts over when more came than fit: none may be missing unseen", async () => {
    const { add, page, show, seen, comeBack } = await open({})
    await show()
    for (let nth = 0; nth < 26; nth += 1) await add({}, -1 - nth)
    comeBack()
    await vi.waitUntil(() => seen()?.length === 25)
    expect(page.state().nextCursor).not.toBeNull()
  })

  test("a page that doesn't come is said, and can be asked for again", async () => {
    const { ids, page, server, show, seen } = await open(...many(30))
    await show()
    server.works = false
    await page.showMore()
    expect(page.state()).toMatchObject({ more: "failed", focus: null })
    // "Try again" goes while it is busy: the focus waits at the end, and is
    // on the first new one, or on the button again.
    const again = page.showMore()
    expect(page.state().focus).toEqual({ field: END })
    await again
    expect(page.state().focus).toEqual({ field: MORE })
    server.works = true
    await page.showMore()
    expect(page.state().focus).toEqual({ field: rowOf(ids[25] ?? "") })
    expect(seen()).toEqual(ids)
  })
})

describe("a search", () => {
  const typed = async (page: { search: (words: string) => unknown }) => {
    page.search("la")
    page.search("lark ")
    await vi.advanceTimersByTimeAsync(TYPING_MS)
  }

  test("asks once, after the last letter", async () => {
    const { ids, page, server, show, seen, settled } = await open(
      { name: "Larkhaven" },
      { name: "Driftwood" }
    )
    await show()
    server.asked.length = 0
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    await typed(page)
    vi.useRealTimers()
    expect(page.state()).toMatchObject({ typed: "lark ", words: "lark" })
    await settled()
    expect(server.asked).toEqual(["lead.list"])
    expect(seen()).toEqual(ids.slice(0, 1))
    // Cleared, all are back at once, and the next letter goes into the field.
    await page.clearSearch()
    expect(seen()).toEqual(ids)
    expect(page.state()).toMatchObject({ typed: "", focus: { field: SEARCH } })
  })

  test("a look before the pause is over takes what is typed", async () => {
    const { ids, page, show, seen, settled, comeBack } = await open(
      { name: "Larkhaven" },
      { name: "Driftwood" }
    )
    await show()
    void page.search("lark")
    comeBack()
    expect(page.state().words).toBe("lark")
    await settled()
    expect(seen()).toEqual(ids.slice(0, 1))
  })

  test("so does another view", async () => {
    const { ids, page, show, seen } = await open(
      { name: "Larkhaven", status: "saved" },
      { name: "Driftwood", status: "saved" }
    )
    await show()
    void page.search("lark")
    // Its address was made before the pause was over.
    await page.open({ view: "saved", sourceId: "", words: "" })
    expect(page.state()).toMatchObject({ typed: "lark", words: "lark" })
    expect(seen()).toEqual(ids.slice(0, 1))
  })

  test("left before the pause is over: the field says what the list has", async () => {
    const { page, show } = await open({ name: "Larkhaven" })
    const leave = await show()
    void page.search("lark")
    leave()
    expect(page.state()).toMatchObject({ typed: "", words: "" })
  })

  test("spaces around the same words ask nothing", async () => {
    const { page, server, show } = await open({ name: "Larkhaven" })
    await show({ words: "lark" })
    server.asked.length = 0
    void page.search("lark  ")
    await new Promise((done) => setTimeout(done, TYPING_MS + 50))
    expect(server.asked).toEqual([])
  })

  test("through every view, only when asked for, newest first", async () => {
    const { ids, page, server, show, seen } = await open(
      { name: "Lark one", status: "dismissed" },
      { name: "Lark two", status: "saved" },
      { name: "Another" },
      { name: "Lark three", status: "won" }
    )
    await show({ words: "lark" })
    expect(seen()).toEqual([])
    server.asked.length = 0
    await page.everywhere()
    expect(server.asked).toEqual(Array(5).fill("lead.list"))
    expect(seen()).toEqual([ids[0], ids[1], ids[3]])
    expect(page.state()).toMatchObject({
      hasRest: false,
      focus: { field: LIST },
    })
    // Asked again when you come back; a view by its name is only that one.
    await page.open({ view: "saved", sourceId: "", words: "lark" })
    expect(page.state().isEverywhere).toBe(false)
    expect(seen()).toEqual([ids[1]])
    await page.everywhere()
    await page.clearSearch()
    expect(page.state().isEverywhere).toBe(false)
  })

  test("found in every view, whatever was asked for before", async () => {
    const { ids, page, server, show, seen } = await open(
      { name: "Lark one", status: "dismissed" },
      { name: "Oak" },
      { name: "Lark two", source: 1 }
    )
    await show({ sourceId: "sources-places.map" })
    server.asked.length = 0
    await page.find("lark")
    expect(server.asked).toEqual(Array(5).fill("lead.list"))
    expect(seen()).toEqual([ids[0], ids[2]])
    expect(page.state()).toMatchObject({
      typed: "lark",
      words: "lark",
      sourceId: "",
      isEverywhere: true,
      focus: { field: LIST },
    })
  })

  test("more than can be looked for: as much of it as can", async () => {
    const { page, show, seen, ids } = await open({ name: "a".repeat(120) })
    await show()
    await page.find("a".repeat(150))
    expect(page.state()).toMatchObject({
      failed: null,
      words: "a".repeat(100),
    })
    expect(seen()).toEqual(ids)
    // Not half of the last one.
    await page.find(`${"a".repeat(99)}🙂`)
    expect(page.state()).toMatchObject({ failed: null, words: "a".repeat(99) })
  })

  test("after one is added: read again, with the counts", async () => {
    const { add, page, server, show, seen } = await open()
    await show()
    expect(seen()).toEqual([])
    const leadId = await add()
    server.asked.length = 0
    await page.readAgain()
    expect(server.asked.toSorted()).toEqual(["lead.list", "lead.overview"])
    expect(seen()).toEqual([leadId])
    // The button that added it was all there was on the screen.
    expect(page.state().focus).toEqual({ field: "leads-add", isIfLost: true })
  })

  test("through every view: back to this one alone by its name", async () => {
    const { ids, page, show, seen } = await open(
      { name: "Lark one", status: "saved" },
      { name: "Lark two" }
    )
    await show({ words: "lark" })
    await page.everywhere()
    expect(seen()).toHaveLength(2)
    await page.onlyHere()
    expect(seen()).toEqual(ids.slice(1))
  })

  test("through every view: one that moves meanwhile is there once", async () => {
    const { db, ids, page, server, show, seen } = await open({
      name: "Lark one",
    })
    await show({ words: "lark" })
    let isMoved = false
    server.after = async () => {
      if (isMoved) return
      isMoved = true
      await db.update(leads).set({ status: "saved", version: 2 })
    }
    server.isOneByOne = true
    await page.everywhere()
    expect(seen()).toEqual(ids)
    expect(page.state().rows?.[0]?.status).toBe("saved")
  })

  test("through every view fails as a whole when one of them does", async () => {
    const { page, server, show } = await open({ name: "Lark" })
    await show({ words: "x" })
    server.works = false
    await page.everywhere()
    expect(page.state()).toMatchObject({ rows: null, failed: {} })
  })
})

describe("it doesn't come", () => {
  test("is said, and reported with an id; then it does", async () => {
    const { page, server, report, show, seen, ids } = await open({})
    server.works = false
    await show()
    await vi.waitUntil(() => page.state().failed?.id)
    expect(page.state().failed).toEqual({ id: "0193c7d2" })
    expect(report).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "boundary",
        route: "/leads",
        message: "Error: The leads didn't load",
      })
    )
    await page.tryAgain()
    expect(page.state().focus).toEqual({ field: TRY_AGAIN })
    server.works = true
    await page.tryAgain()
    expect(page.state()).toMatchObject({ failed: null, focus: { field: LIST } })
    expect(seen()).toEqual(ids)
  })

  test("after a button that went: the focus is on the way to try again", async () => {
    const { page, server, show } = await open({ name: "Larkhaven" })
    await show({ words: "oak" })
    server.works = false
    await page.everywhere()
    expect(page.state().focus).toEqual({ field: TRY_AGAIN })
    server.works = true
    await page.tryAgain()
    page.toList()
    server.works = false
    await page.open({ view: "new", sourceId: "sources-places.map", words: "" })
    expect(page.state().focus).toEqual({ field: TRY_AGAIN })
    // Nobody pressed anything that went: the focus stays where it is.
    server.works = true
    await page.tryAgain()
    server.works = false
    const { focus } = page.state()
    await page.open({ view: "saved", sourceId: "", words: "" })
    expect(page.state().focus).toBe(focus)
  })

  test("without a connection nobody is told: nothing is wrong here", async () => {
    const { page, server, report, host, show, connect, seen } = await open({})
    server.works = false
    host.navigator.onLine = false
    await show()
    expect(page.state()).toMatchObject({ offline: true, failed: { id: null } })
    expect(report).not.toHaveBeenCalled()
    server.works = true
    connect(true)
    await vi.waitUntil(() => seen()?.length === 1)
    expect(page.state().offline).toBe(false)
  })

  test("what is there stays, also when the connection goes", async () => {
    const { ids, server, report, show, seen, comeBack, connect } = await open(
      {}
    )
    await show()
    server.works = false
    const before = server.answered
    comeBack()
    await vi.waitUntil(() => server.answered >= before + 2)
    await new Promise((done) => setTimeout(done))
    expect(report).not.toHaveBeenCalled()
    expect(seen()).toEqual(ids)
    connect(false)
    comeBack()
    expect(server.answered).toBe(before + 2)
    expect(seen()).toEqual(ids)
  })

  test("signed out: to the sign-in page", async () => {
    const { page, server, host, watch } = await open({})
    server.signedIn = false
    void page.open({ view: "new", sourceId: "", words: "" })
    watch()
    await vi.waitUntil(() => host.location.replace.mock.calls.length > 0)
    expect(host.location.replace).toHaveBeenCalledWith(
      expect.stringContaining("/sign-in")
    )
  })
})

describe("the screen", () => {
  test("its buttons start what they say", async () => {
    const { ids, page, server, show, seen, settled } = await open(
      { name: "Lark one", status: "saved" },
      { name: "Lark two" },
      ...many(30)
    )
    await show({ words: "lark" })
    page.on.everywhere()
    await settled()
    expect(seen()).toEqual(ids.slice(0, 2))
    page.on.onlyHere()
    await settled()
    expect(seen()).toEqual(ids.slice(1, 2))
    page.on.typed({ target: { value: "nobody" } })
    await vi.waitUntil(() => seen()?.length === 0)
    page.on.clearSearch()
    await settled()
    expect(seen()).toHaveLength(25)
    page.on.showMore()
    await vi.waitUntil(() => seen()?.length === 31)
    server.works = false
    void page.open({ view: "saved", sourceId: "", words: "" })
    await vi.waitUntil(() => page.state().failed)
    server.works = true
    page.on.tryAgain()
    await vi.waitUntil(() => seen()?.length === 1)
  })

  test("so do the message after a new lead, and the sheet that added it", async () => {
    const { add, ids, page, seen, settled, show } = await open(
      { name: "Lark one", status: "saved" },
      { name: "Wren" }
    )
    await show()
    page.on.find("lark")
    await settled()
    expect(seen()).toEqual(ids.slice(0, 1))
    page.on.find("wren")
    await settled()
    const leadId = await add({ name: "Wren two" })
    page.on.readAgain()
    await vi.waitUntil(() => seen()?.includes(leadId))
  })
})
