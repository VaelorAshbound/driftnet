import { describe, expect, test, vi } from "vite-plus/test"
import { held, many, slow, useDecisions } from "#test/support/decisions.ts"
import { rowOf } from "./places.ts"

// DN-70: a list, another move or a later message comes before the answer.
const open = useDecisions()

describe("a list that comes meanwhile", () => {
  test("was asked for before: it doesn't bring the row back", async () => {
    const { id, ids, page, server, show, seen, comeBack, folded, counts } =
      await open({}, {})
    await show()
    let answer = () => {}
    const slow = new Promise<void>((done) => (answer = done))
    server.wait = () => slow
    server.asked.length = 0
    comeBack()
    await vi.waitUntil(() => server.asked.includes("lead.list"))
    server.wait = () => undefined
    await page.decide(id(0), "saved")
    await folded()
    answer()
    await vi.waitUntil(
      () => server.asked.filter((one) => one === "lead.list").length === 2
    )
    await vi.waitFor(() => expect(server.answered).toBeGreaterThan(6))
    expect(seen()).toEqual(ids.slice(1))
    expect(counts()).toMatchObject({ new: 1, saved: 1 })
  })

  test("comes before our server answered: it is read again after that", async () => {
    const { id, ids, page, server, show, seen, lookAgain, folded } = await open(
      {},
      {}
    )
    await show()
    let answer = () => {}
    const slow = new Promise<void>((done) => (answer = done))
    server.wait = () => slow
    const sent = page.decide(id(0), "saved")
    await folded()
    server.wait = () => undefined
    expect(await lookAgain()).toBe(true)
    expect(seen()).toEqual(ids.slice(1))
    server.asked.length = 0
    answer()
    await sent
    await vi.waitUntil(() => server.asked.includes("lead.list"))
  })

  test("Save, and Saved at once: the lead is there", async () => {
    const { id, ids, page, server, show, seen, settled } = await open({}, {})
    await show()
    const save = held(server, "before")
    const sent = page.decide(id(0), "saved")
    const answer = held(server, "wait")
    const { done } = server
    void page.open({ view: "saved", sourceId: "", words: "" })
    // Read before our server had the move, and here after it.
    await vi.waitUntil(() => server.done > done)
    save()
    await sent
    answer()
    await settled()
    expect(seen()).toEqual([ids[0]])
  })

  test("Save, and a look at once: it isn’t back, and it is counted", async () => {
    const { id, ids, page, server, show, seen, comeBack, folded, counts } =
      await open({}, {})
    await show()
    const save = held(server, "before")
    const sent = page.decide(id(0), "saved")
    let answer = () => {}
    const slow = new Promise<void>((go) => (answer = go))
    server.wait = () => slow
    const { done } = server
    comeBack()
    await vi.waitUntil(() => server.done === done + 2)
    server.wait = () => undefined
    save()
    await sent
    await folded()
    const { answered } = server
    answer()
    // Those two, and the two that are asked for again.
    await vi.waitUntil(() => server.answered === answered + 4)
    await vi.waitFor(() => expect(counts()).toMatchObject({ new: 1, saved: 1 }))
    expect(seen()).toEqual(ids.slice(1))
  })

  test("an Undo, and the next page at once: the lead isn’t in it", async () => {
    const saved = many(25).map((lead) => ({
      ...lead,
      status: "saved" as const,
    }))
    const { id, ids, page, server, show, seen, settled, folded } = await open(
      ...saved,
      { name: "Larkhaven" }
    )
    await show()
    await page.decide(id(25), "saved")
    await folded()
    void page.open({ view: "saved", sourceId: "", words: "" })
    await settled()
    const undo = held(server, "before")
    const undone = page.undo()
    const { done } = server
    const answer = held(server, "wait")
    const more = page.showMore()
    await vi.waitUntil(() => server.done > done)
    undo()
    await undone
    answer()
    await more
    expect(seen()).toEqual(ids.slice(0, 25))
  })

  test("left while the row folds: it is gone when you come back", async () => {
    const { id, ids, page, show, seen, said } = await open({}, {})
    const stop = await show()
    const sent = page.decide(id(0), "saved")
    stop()
    expect(seen()).toEqual(ids.slice(1))
    expect(page.state().leaving).toBeNull()
    expect(said.last).toBe("")
    await sent
  })
})

describe("two moves of one lead", () => {
  test("another device was first: the Undo doesn't take that back", async () => {
    const { id, page, show, server, status, said, elsewhere, seen, counts } =
      await open({ name: "Larkhaven" })
    await show()
    await elsewhere(0, "won")
    const answer = slow(server)
    void page.decide(id(0), "saved")
    const undone = page.undo()
    answer()
    await undone
    expect(await status(0)).toBe("won")
    expect(seen()).toEqual([])
    expect(counts()).toMatchObject({ new: 0, saved: 0, closed: 1 })
    expect(said.told).toEqual(["It changed on another device: Larkhaven"])
  })

  test("both saved it: the Undo of one isn't the other's", async () => {
    const { id, page, show, server, status, said, elsewhere } = await open({
      name: "Larkhaven",
    })
    await show()
    await elsewhere(0, "saved")
    const answer = slow(server)
    void page.decide(id(0), "saved")
    const undone = page.undo()
    answer()
    await undone
    expect(await status(0)).toBe("saved")
    expect(said.told).toEqual(["It changed on another device: Larkhaven"])
  })

  test("the first one failed: there is nothing to undo", async () => {
    const { id, ids, page, show, server, status, said, seen } = await open({})
    await show()
    const answer = slow(server)
    server.no = { kind: "limited", seconds: 60 }
    server.fails = 1
    server.asked.length = 0
    void page.decide(id(0), "saved")
    const undone = page.undo()
    answer()
    await undone
    expect(await status(0)).toBe("new")
    expect(seen()).toEqual(ids)
    expect(server.asked).toEqual([])
    expect(said).toMatchObject({ last: "", told: [] })
  })

  test("nobody knows of the first one, but it came through: undone", async () => {
    const { id, ids, page, show, server, status, said, seen } = await open({})
    await show()
    const answer = slow(server)
    server.after = () => {
      server.after = () => undefined
      // The look at how it is gets lost as well.
      server.fails = 1
      throw new Error("lost")
    }
    void page.decide(id(0), "saved")
    const undone = page.undo()
    answer()
    await undone
    expect(await status(0)).toBe("new")
    expect(seen()).toEqual(ids)
    expect(said).toMatchObject({ last: "", told: [] })
  })

  test.each([true, false])(
    "no answer to either (saved: %s): Undo still knows both",
    async (isSaved) => {
      const { id, ids, page, server, show, seen, status, said, counts } =
        await open({}, {}, {})
      await show()
      const answer = slow(server)
      if (isSaved)
        server.after = () => {
          server.after = () => undefined
          server.works = false
          throw new Error("lost")
        }
      else server.works = false
      void page.decide(id(0), "saved")
      const undone = page.undo()
      answer()
      await undone
      expect(await status(0)).toBe(isSaved ? "saved" : "new")
      expect(said.last).toContain("No answer from Driftnet")
      server.works = true
      server.asked = []
      said.undo()
      await vi.waitUntil(() => server.asked.includes("lead.setStatus"))
      await vi.waitFor(async () => expect(await status(0)).toBe("new"))
      expect(seen()).toEqual(ids)
      expect(counts()).toMatchObject({ new: 3, saved: 0 })
      expect(said.told).toEqual([])
    }
  )

  test.each([
    ["it came through: the next one goes on from there", 2, "dismissed"],
    ["another device went on from it: that stays", 4, "saved"],
  ] as const)("no answer, and %s", async (_, version, is) => {
    const { id, page, server, show, status, elsewhere, note } = await open({})
    await show()
    server.works = false
    await page.decide(id(0), "saved")
    expect(note(0)?.kind).toBe("silent")
    await elsewhere(0, "saved", version)
    server.works = true
    await page.decide(id(0), "dismissed")
    expect(await status(0)).toBe(is)
    expect(note(0)?.kind).toBe(is === "saved" ? "changed" : undefined)
  })

  test("it was undone on another device too: decided again, it counts", async () => {
    const { id, page, show, server, status, elsewhere, folded, note } =
      await open({})
    await show()
    await page.decide(id(0), "saved")
    await folded()
    await elsewhere(0, "new", 3)
    const answer = slow(server)
    void page.undo()
    const again = page.decide(id(0), "dismissed")
    answer()
    await again
    expect(await status(0)).toBe("dismissed")
    expect(note(0)).toBeUndefined()
  })
})

describe("a message's Undo", () => {
  test("stays when the move before it fails", async () => {
    const { id, page, server, show, status, said, note, folded } = await open(
      { name: "Lark" },
      { name: "Larkhaven" },
      {}
    )
    await show()
    server.fails = 1
    const answer = slow(server)
    const first = page.decide(id(0), "saved")
    await folded()
    await page.decide(id(1), "dismissed")
    await folded()
    answer()
    await first
    expect(note(0)?.kind).toBe("failed")
    expect(said.last).toBe("Dismissed: Larkhaven")
    said.undo()
    await vi.waitFor(async () => expect(await status(1)).toBe("new"))
  })

  test("shows the lead, also over new ones that wait on top", async () => {
    const all = await open({}, { status: "dismissed" }, {}, {})
    const { id, ids, page, host, show, seen, elsewhere, folded } = all
    await show()
    host.scrollY = 500
    await page.decide(id(0), "saved")
    await folded()
    await elsewhere(1, "new")
    all.comeBack()
    await vi.waitUntil(() => page.state().unseen === 1)
    await page.undo()
    expect(seen()).toEqual(ids)
    expect(page.state().focus).toEqual({ field: rowOf(id(0)) })
  })

  test("is never for another lead than the one it names", async () => {
    const { id, page, show, server, said, status, folded } = await open(
      { name: "Anchor" },
      { name: "Beacon" }
    )
    await show()
    await page.decide(id(0), "saved")
    await folded()
    server.no = { kind: "limited", seconds: 60 }
    server.fails = 1
    const answer = slow(server)
    const undone = page.undo()
    await page.decide(id(1), "dismissed")
    answer()
    await undone
    expect(said).toMatchObject({
      last: "Dismissed: Beacon",
      told: ["Undo didn’t reach Driftnet: Anchor"],
    })
    said.undo()
    await vi.waitFor(async () => expect(await status(1)).toBe("new"))
    expect(await status(0)).toBe("saved")
  })

  test("before the answer, and it failed: tried again, it knows more", async () => {
    const { id, page, show, server, said, status } = await open({})
    await show()
    const answer = slow(server)
    void page.decide(id(0), "saved")
    server.after = () => {
      server.after = () => undefined
      server.fails = 2
    }
    const undone = page.undo()
    answer()
    await undone
    expect(await status(0)).toBe("saved")
    said.undo()
    await vi.waitFor(async () => expect(await status(0)).toBe("new"))
    expect(said.told).toEqual([])
  })

  test("without a connection: said, and still there after that", async () => {
    const { id, page, show, said, status, connect, folded } = await open({
      name: "Larkhaven",
    })
    await show()
    await page.decide(id(0), "saved")
    await folded()
    connect(false)
    await page.undo()
    expect(await status(0)).toBe("saved")
    expect(said.last).toBe("Undo needs a connection: Larkhaven")
    connect(true)
    said.undo()
    await vi.waitFor(async () => expect(await status(0)).toBe("new"))
  })
})

describe("a list of more than one page", () => {
  test("the last one that is here comes back to its place", async () => {
    const { id, ids, page, show, seen, folded } = await open(...many(30))
    await show()
    await page.decide(id(24), "saved")
    await folded()
    await page.undo()
    expect(seen()).toEqual(ids.slice(0, 25))
    expect(page.state().focus).toEqual({ field: rowOf(id(24)) })
    await page.showMore()
    expect(seen()).toEqual(ids)
  })

  test("so does the last one of the second page", async () => {
    const { id, ids, page, show, seen, folded } = await open(...many(55))
    await show()
    await page.showMore()
    await page.decide(id(49), "saved")
    await folded()
    await page.undo()
    expect(seen()).toEqual(ids.slice(0, 50))
  })

  test("undone while its page is on the way: it comes with the next", async () => {
    const { id, ids, page, server, show, seen, settled, folded } = await open(
      ...many(30)
    )
    await show()
    await page.showMore()
    await page.decide(id(29), "saved")
    await folded()
    const to = (view: "new" | "saved") =>
      page.open({ view, sourceId: "", words: "" })
    void to("saved")
    await settled()
    void to("new")
    await settled()
    const answer = slow(server)
    const more = page.showMore()
    const undone = page.undo()
    answer()
    await Promise.all([more, undone])
    await vi.waitUntil(() => page.state().nextCursor)
    await page.showMore()
    expect(seen()).toEqual(ids)
  })

  test("one of a page that isn't here yet comes with it, once", async () => {
    const { id, ids, page, show, seen, settled, folded } = await open(
      ...many(30)
    )
    await show()
    await page.showMore()
    await page.decide(id(29), "saved")
    await folded()
    const to = (view: "new" | "saved") =>
      page.open({ view, sourceId: "", words: "" })
    void to("saved")
    await settled()
    void to("new")
    await settled()
    await page.undo()
    expect(seen()).toEqual(ids.slice(0, 25))
    await page.showMore()
    expect(seen()).toEqual(ids)
  })

  test("a page from before an Undo doesn't show how it was", async () => {
    const saved = many(25).map((lead) => ({
      ...lead,
      status: "saved" as const,
    }))
    const { id, ids, page, server, show, seen, settled, status, folded } =
      await open(...saved, { name: "Larkhaven" })
    await show()
    await page.decide(id(25), "saved")
    await folded()
    void page.open({ view: "saved", sourceId: "", words: "" })
    await settled()
    expect(page.state().nextCursor).not.toBeNull()
    // Read before the Undo, and here after it.
    let answer = () => {}
    let isRead = false
    server.after = () => {
      isRead = true
      server.after = () => undefined
      return new Promise<void>((done) => (answer = done))
    }
    const more = page.showMore()
    await vi.waitUntil(() => isRead)
    await page.undo()
    expect(await status(25)).toBe("new")
    answer()
    await more
    expect(seen()).toEqual(ids.slice(0, 25))
  })

  test("the last of the ones you read: the held ones take their place", async () => {
    const { id, add, page, host, show, seen, comeBack, folded } = await open({})
    await show()
    host.scrollY = 500
    for (let nth = 1; nth <= 30; nth += 1) await add({}, -nth)
    comeBack()
    await vi.waitUntil(() => page.state().held)
    void page.decide(id(0), "saved")
    await folded()
    expect(seen()).toHaveLength(25)
    expect(page.state()).toMatchObject({ held: null, unseen: 0 })
    expect(page.state().nextCursor).not.toBeNull()
    expect(page.state().end?.leadId).toBe(seen()?.at(-1))
  })
})

describe("another list", () => {
  test("Undo doesn't put a lead where nobody knows if it belongs", async () => {
    const { id, ids, page, show, seen, settled, folded } = await open(
      { name: "Anchor" },
      { name: "Lark" }
    )
    await show()
    await page.decide(id(0), "saved")
    await folded()
    void page.open({ view: "new", sourceId: "", words: "lark" })
    await settled()
    await page.undo()
    expect(seen()).toEqual(ids.slice(1))
  })

  test("while the row folds: it isn't taken out of where it went", async () => {
    const { id, ids, page, show, seen, settled } = await open({}, {})
    await show()
    await page.decide(id(0), "saved")
    void page.open({ view: "saved", sourceId: "", words: "" })
    await settled()
    expect(page.state().leaving).toBeNull()
    await new Promise((done) => setTimeout(done, 250))
    expect(seen()).toEqual(ids.slice(0, 1))
  })

  test("nothing is decided on rows that answer something else", async () => {
    const { id, page, server, show, status } = await open({})
    await show()
    const answer = slow(server)
    void page.open({ view: "new", sourceId: "", words: "lead" })
    expect(page.state().stale).toBe(true)
    expect(page.decide(id(0), "saved")).toBeUndefined()
    answer()
    expect(await status(0)).toBe("new")
  })

  test("the tab is closed, and nobody knows: it doesn't say no", async () => {
    const { id, page, server, show, said } = await open({ name: "Larkhaven" })
    const stop = await show()
    server.fails = 2
    const sent = page.decide(id(0), "saved")
    stop()
    await sent
    expect(said.told).toEqual([
      "No answer from Driftnet: Larkhaven may be saved already.",
    ])
  })

  test("the tab is closed, and you are signed out: it says so", async () => {
    const { id, page, server, show, said } = await open({ name: "Larkhaven" })
    const stop = await show()
    server.signedIn = false
    const sent = page.decide(id(0), "saved")
    stop()
    await sent
    expect(said.told).toEqual(["Not saved: Larkhaven. You’re signed out."])
  })
})
