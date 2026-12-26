import { eq } from "drizzle-orm"
import { describe, expect, test, vi } from "vite-plus/test"
import { aLead } from "#test/support/a-lead.ts"
import { many, useDecisions } from "#test/support/decisions.ts"
import type { Id } from "#/lib/ids.ts"
import type { LeadRow } from "../../contract.ts"
import { leads } from "../../schema.ts"
import { stillSaid } from "./decide.ts"

// DN-70: what our server says no to, or doesn’t answer, and what the row says
// then.
const open = useDecisions()

describe("our server says no", () => {
  test("nothing changed: the row is back, and says so", async () => {
    const { id, ids, page, server, show, seen, said, counts, note, folded } =
      await open({}, {})
    await show()
    server.fails = 1
    await page.decide(id(0), "saved")
    expect(seen()).toEqual(ids)
    expect(page.state().leaving).toBeNull()
    expect(note(0)).toEqual({ kind: "failed", to: "saved" })
    expect(page.state().back).toBe(ids[0])
    expect(counts()).toMatchObject({ new: 2, saved: 0 })
    expect(said.last).toBe("")
    await page.decide(id(0), "saved")
    await folded()
    expect(note(0)).toBeUndefined()
    expect(seen()).toEqual(ids.slice(1))
  })

  test("too many tries: it said no itself, so nobody asks how it is", async () => {
    const { id, ids, page, server, show, seen, note } = await open({}, {})
    await show()
    server.no = { kind: "limited", seconds: 60 }
    server.fails = 1
    server.asked = []
    await page.decide(id(0), "saved")
    expect(seen()).toEqual(ids)
    expect(note(0)).toEqual({ kind: "failed", to: "saved" })
    expect(server.asked).toEqual([])
  })

  test("the answer got lost: it is saved, not an error", async () => {
    const { id, page, show, seen, status, said, loseOne, folded } = await open({
      name: "Larkhaven",
    })
    await show()
    loseOne()
    await page.decide(id(0), "saved")
    await folded()
    expect(seen()).toEqual([])
    expect(said).toMatchObject({ last: "Saved: Larkhaven", told: [] })
    expect(await status(0)).toBe("saved")
    // Undo knows the version it has now.
    await page.undo()
    expect(await status(0)).toBe("new")
  })

  test("nobody knows: the next try finds it saved, by this device", async () => {
    const { id, page, server, show, status, said, note, folded } = await open(
      {}
    )
    await show()
    server.after = () => {
      server.works = false
      throw new Error("lost")
    }
    await page.decide(id(0), "saved")
    expect(note(0)).toEqual({ kind: "silent", to: "saved" })
    expect(await status(0)).toBe("saved")
    server.after = () => undefined
    server.works = true
    await page.decide(id(0), "saved")
    await folded()
    expect(note(0)).toBeUndefined()
    expect(said.told).toEqual([])
  })

  test("one before did come through: the next one fails, and isn’t sent again", async () => {
    const all = await open({})
    const { id, page, server, show, status, note, folded } = all
    await show()
    all.loseOne()
    server.fails = 0
    const lost = server.after
    server.after = () => {
      server.works = false
      return lost()
    }
    await page.decide(id(0), "saved")
    expect(note(0)?.kind).toBe("silent")
    server.works = true
    server.fails = 1
    await page.decide(id(0), "dismissed")
    await folded()
    expect(await status(0)).toBe("saved")
    expect(note(0)).toEqual({ kind: "failed", to: "dismissed" })
    expect(page.state().rows?.[0]?.status).toBe("saved")
    await page.decide(id(0), "dismissed")
    expect(await status(0)).toBe("dismissed")
  })

  test("another device saved it already: said, and nothing to undo", async () => {
    const { id, page, show, seen, said, elsewhere, folded } = await open({
      name: "Larkhaven",
    })
    await show()
    await elsewhere(0, "saved")
    await page.decide(id(0), "saved")
    await folded()
    expect(seen()).toEqual([])
    expect(said).toMatchObject({
      told: ["Already saved on another device: Larkhaven"],
      last: "",
    })
  })

  test("another device wanted something else: the row says how it is now", async () => {
    const { id, ids, page, show, seen, status, elsewhere, note, counts } =
      await open({}, {})
    await show()
    await elsewhere(0, "dismissed")
    await page.decide(id(0), "saved")
    expect(seen()).toEqual(ids)
    expect(note(0)).toEqual({ kind: "changed", to: "saved" })
    expect(page.state().rows?.[0]).toMatchObject({
      status: "dismissed",
      version: 2,
    })
    expect(counts()).toMatchObject({ new: 1, saved: 0, dismissed: 1 })
    // You decide again, about what it is now.
    await page.decide(id(0), "new")
    expect(await status(0)).toBe("new")
    expect(note(0)).toBeUndefined()
  })

  test("another device deleted it: the row goes, and it is said", async () => {
    const { id, db, ids, page, show, seen, said, counts } = await open(
      { name: "Larkhaven" },
      {}
    )
    await show()
    await db.delete(leads).where(eq(leads.id, id(0)))
    await page.decide(id(0), "saved")
    // It isn't in Saved: the counts are asked for again.
    await vi.waitFor(() => expect(counts()).toMatchObject({ new: 1, saved: 0 }))
    expect(seen()).toEqual(ids.slice(1))
    expect(said.last).toBe("")
    expect(said.told).toEqual([
      "That lead is gone: Larkhaven isn’t in Driftnet any more.",
    ])
  })

  test("you are in another view by then: it is said over the page", async () => {
    const { id, ids, page, server, show, seen, settled, said, folded } =
      await open({ name: "Larkhaven" }, { status: "saved" })
    await show()
    let answer = () => {}
    const slow = new Promise<void>((done) => (answer = done))
    server.fails = 1
    server.wait = () => slow
    const sent = page.decide(id(0), "dismissed")
    await folded()
    server.wait = () => undefined
    void page.open({ view: "saved", sourceId: "", words: "" })
    answer()
    await sent
    await settled()
    expect(seen()).toEqual(ids.slice(1))
    expect(page.state().notes).toEqual({})
    expect(said).toMatchObject({ last: "", told: ["Not dismissed: Larkhaven"] })
  })
})

describe("what the row says", () => {
  test("stays when the list is read again, until you decide", async () => {
    const { id, ids, page, show, seen, elsewhere, note, lookAgain, folded } =
      await open({}, {})
    await show()
    await elsewhere(0, "dismissed")
    await page.decide(id(0), "saved")
    await lookAgain()
    expect(seen()).toEqual(ids)
    expect(note(0)).toEqual({ kind: "changed", to: "saved" })
    expect(page.state().rows?.[0]?.status).toBe("dismissed")
    await page.decide(id(0), "new")
    await folded().catch(() => {})
    await lookAgain()
    expect(note(0)).toBeUndefined()
    expect(seen()).toEqual(ids)
  })

  test("moves nothing of what you read when many new ones come", async () => {
    const all = await open(...many(5))
    const { id, ids, add, page, host, show, seen, elsewhere, note } = all
    await show()
    await elsewhere(2, "won")
    await page.decide(id(2), "saved")
    host.scrollY = 500
    const added: string[] = []
    for (let nth = 1; nth <= 30; nth += 1)
      added.unshift(await add({ name: `Later ${nth}` }, -nth))
    all.comeBack()
    await vi.waitUntil(() => page.state().held)
    expect(seen()).toEqual(ids)
    expect(note(2)?.kind).toBe("changed")
    // Asked for: the newest ones, and still that one, in its place.
    page.showNew()
    host.scrollY = 0
    expect(seen()).toEqual([...added.slice(0, 25), id(2)])
    await all.lookAgain()
    expect(seen()).toEqual([...added.slice(0, 26), id(2)])
    // The list goes on after the last one of ours.
    await page.decide(added[25] ?? "", "saved")
    await all.folded()
    await page.undo()
    expect(seen()).toEqual([...added.slice(0, 26), id(2)])
    await page.showMore()
    expect(seen()).toEqual([...added, ...ids])
  })

  test("is settled when it is read again: it came through", async () => {
    const all = await open({ name: "Lark" })
    const { id, page, server, show, settled, note, lookAgain } = all
    await show({ words: "lark" })
    void page.everywhere()
    await settled()
    server.after = () => {
      server.after = () => undefined
      server.works = false
      throw new Error("lost")
    }
    await page.decide(id(0), "saved")
    expect(note(0)?.kind).toBe("silent")
    server.works = true
    await lookAgain()
    expect(page.state().rows?.[0]?.status).toBe("saved")
    expect(note(0)).toBeUndefined()
  })

  test("and when it didn’t: then we know that nothing changed", async () => {
    const { id, page, server, show, note, lookAgain, status } = await open(
      {},
      {}
    )
    await show()
    server.works = false
    await page.decide(id(0), "saved")
    expect(note(0)?.kind).toBe("silent")
    server.works = true
    await lookAgain()
    expect(note(0)).toEqual({ kind: "failed", to: "saved" })
    await page.decide(id(0), "saved")
    expect(await status(0)).toBe("saved")
  })

  test("not by a page that doesn’t have it, nor what another device did", () => {
    const [a, b, c] = ["a", "b", "c"].map((id) =>
      aLead({ leadId: id as Id<"Lead"> })
    ) as [LeadRow, LeadRow, LeadRow]
    const silent = { kind: "silent", to: "saved" } as const
    const changed = { kind: "changed", to: "new" } as const
    const notes = { a: silent, b: silent, c: changed }
    const read = [{ ...a }, b, { ...c }]
    expect(stillSaid({ notes, rows: [a, b, c] }, read)).toEqual({
      a: { kind: "failed", to: "saved" },
      b: silent,
      c: changed,
    })
  })

  test("says that it changed when another device did it meanwhile", async () => {
    const { id, page, server, show, elsewhere, note, lookAgain } = await open({
      name: "Lark",
    })
    await show({ words: "lark" })
    await page.everywhere()
    server.fails = 1
    await page.decide(id(0), "dismissed")
    expect(note(0)?.kind).toBe("failed")
    await elsewhere(0, "saved")
    await lookAgain()
    expect(page.state().rows?.[0]?.status).toBe("saved")
    expect(note(0)?.kind).toBe("changed")
  })

  test("goes with its row", async () => {
    const { id, ids, page, server, show, seen, elsewhere, note, lookAgain } =
      await open({}, {})
    await show()
    server.fails = 1
    await page.decide(id(0), "saved")
    expect(note(0)?.kind).toBe("failed")
    await elsewhere(0, "won")
    await lookAgain()
    expect(seen()).toEqual(ids.slice(1))
    expect(page.state().notes).toEqual({})
  })
})
