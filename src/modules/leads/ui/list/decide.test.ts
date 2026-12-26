import { eq } from "drizzle-orm"
import { describe, expect, test, vi } from "vite-plus/test"
import { useDecisions } from "#test/support/decisions.ts"
import { leads } from "../../schema.ts"
import { RESTS_MS } from "./decide.ts"
import { LIST, rowOf } from "./places.ts"

// DN-70: Save, Dismiss and Undo in the Leads list, with our real procedures.
// When our server says no: decide-refused.test.ts. When something comes in
// between: decide-late.test.ts.
const open = useDecisions()

describe("a decision", () => {
  test("the row folds away at once, the counts and the focus follow", async () => {
    const { id, ids, page, show, seen, status, said, counts, folded } =
      await open({ name: "Larkhaven" }, {}, {})
    await show()
    const sent = page.decide(id(0), "saved")
    expect(page.state().leaving).toEqual({ leadId: ids[0], to: "saved" })
    expect(counts()).toMatchObject({ new: 2, saved: 1 })
    expect(said.last).toBe("Saved: Larkhaven")
    // The next one still moves: a second tap would hit who knows whom.
    expect(page.decide(id(1), "dismissed")).toBeUndefined()
    await folded()
    expect(seen()).toEqual(ids.slice(1))
    expect(page.state().focus).toEqual({
      field: rowOf(id(1)),
      isIfLost: true,
    })
    await sent
    expect(await status(0)).toBe("saved")
    expect(await status(1)).toBe("new")
  })

  test("on the last one the focus goes up, on the only one to the list", async () => {
    const { id, page, show, folded } = await open({}, {})
    await show()
    void page.decide(id(1), "dismissed")
    await folded()
    expect(page.state().focus?.field).toBe(rowOf(id(0)))
    void page.decide(id(0), "dismissed")
    await folded()
    expect(page.state().focus?.field).toBe(LIST)
  })

  test("only what this view has: nothing for one in contact", async () => {
    const { id, page, show, status } = await open({ status: "talking" })
    await show({ view: "in-contact" })
    expect(page.decide(id(0), "dismissed")).toBeUndefined()
    expect(await status(0)).toBe("talking")
  })

  test("not without a connection", async () => {
    const { id, ids, page, show, seen, connect } = await open({})
    await show()
    connect(false)
    expect(page.decide(id(0), "saved")).toBeUndefined()
    expect(seen()).toEqual(ids)
  })

  test("in a search through every view the row stays, as what it is now", async () => {
    const { id, ids, page, show, seen, settled, status } = await open(
      { name: "Lark one" },
      { name: "Lark two", status: "dismissed" }
    )
    await show({ words: "lark" })
    void page.everywhere()
    await settled()
    await page.decide(id(0), "saved")
    expect(seen()).toEqual(ids)
    expect(page.state().rows?.[0]).toMatchObject({ status: "saved" })
    expect(page.state().focus?.field).toBe(rowOf(id(0)))
    // The other button is where the first one was: not for a double tap.
    expect(page.decide(id(0), "dismissed")).toBeUndefined()
    // With the version it has now.
    await vi.waitUntil(() => page.decide(id(0), "dismissed") !== undefined)
    await vi.waitFor(async () => expect(await status(0)).toBe("dismissed"))
    expect(page.state().rows?.[0]).toMatchObject({ status: "dismissed" })
    expect(page.state().notes).toEqual({})
  })

  test("the last one you read: the new ones on top are here", async () => {
    const { id, add, page, host, show, seen, comeBack, folded } = await open({})
    await show()
    host.scrollY = 500
    const fresh = await add({}, -5)
    comeBack()
    await vi.waitUntil(() => page.state().unseen === 1)
    void page.decide(id(0), "saved")
    await folded()
    expect(page.state().unseen).toBe(0)
    expect(seen()).toEqual([fresh])
  })

  test("signed out: to the sign-in page", async () => {
    const { id, page, server, host, show } = await open({})
    await show()
    server.signedIn = false
    await page.decide(id(0), "saved")
    expect(host.location.replace).toHaveBeenCalledOnce()
  })
})

describe("Undo", () => {
  test("brings it back to its place, with the counts and the focus", async () => {
    const { id, ids, page, show, seen, status, said, counts, folded } =
      await open({}, {}, {})
    await show()
    await page.decide(id(1), "dismissed")
    await folded()
    await page.undo()
    expect(seen()).toEqual(ids)
    expect(counts()).toMatchObject({ new: 3, dismissed: 0 })
    expect(page.state().focus).toEqual({ field: rowOf(id(1)) })
    expect(page.state().back).toBe(ids[1])
    expect(said.last).toBe("")
    expect(await status(1)).toBe("new")
    // Once: there is nothing more to take back.
    await page.undo()
    // And it can be decided again.
    await page.decide(id(1), "saved")
    expect(page.state().notes).toEqual({})
    expect(await status(1)).toBe("saved")
  })

  test("while the row still folds, and before our server answered", async () => {
    const { id, ids, page, show, seen, status, server } = await open({}, {})
    await show()
    let answer = () => {}
    const slow = new Promise<void>((done) => (answer = done))
    server.wait = () => slow
    void page.decide(id(0), "saved")
    const undone = page.undo()
    expect(page.state().leaving).toBeNull()
    expect(seen()).toEqual(ids)
    answer()
    await undone
    expect(await status(0)).toBe("new")
    expect(page.state().notes).toEqual({})
  })

  test("from the view it went to: it leaves that one", async () => {
    const { id, ids, page, show, seen, settled, counts, folded } = await open(
      {}
    )
    await show()
    await page.decide(id(0), "saved")
    await folded()
    void page.open({ view: "saved", sourceId: "", words: "" })
    await settled()
    expect(seen()).toEqual(ids)
    await page.undo()
    expect(seen()).toEqual([])
    expect(counts()).toMatchObject({ new: 1, saved: 0 })
  })

  test("doesn't reach our server: it is as it was, and can be tried again", async () => {
    const { id, page, server, show, seen, status, said, counts, folded } =
      await open({ name: "Larkhaven" })
    await show()
    await page.decide(id(0), "saved")
    await folded()
    server.works = false
    await page.undo()
    expect(seen()).toEqual([])
    expect(counts()).toMatchObject({ new: 0, saved: 1 })
    expect(said.last).toBe("No answer from Driftnet: Larkhaven")
    server.works = true
    // Now we know: nothing changed.
    server.fails = 1
    said.undo()
    await vi.waitFor(() =>
      expect(said.last).toBe("Undo didn’t reach Driftnet: Larkhaven")
    )
    said.undo()
    await vi.waitUntil(() => seen()?.length === 1)
    await vi.waitFor(async () => expect(await status(0)).toBe("new"))
  })

  test("another device changed it since: that stays", async () => {
    const { id, page, show, seen, status, said, counts, elsewhere, folded } =
      await open({ name: "Larkhaven" })
    await show()
    await page.decide(id(0), "saved")
    await folded()
    await elsewhere(0, "won", 3)
    await page.undo()
    expect(await status(0)).toBe("won")
    expect(seen()).toEqual([])
    expect(counts()).toMatchObject({ new: 0, saved: 0, closed: 1 })
    expect(said).toMatchObject({
      last: "",
      told: ["It changed on another device: Larkhaven"],
    })
  })
})

describe("the focus", () => {
  test("goes on when a lead is gone before its row has folded", async () => {
    const { id, db, page, show } = await open({}, {})
    await show()
    await db.delete(leads).where(eq(leads.id, id(0)))
    await page.decide(id(0), "saved")
    expect(page.state().focus).toEqual({ field: rowOf(id(1)), isIfLost: true })
  })

  test("goes to one that is there when another device took the next one", async () => {
    const { id, page, show, elsewhere, lookAgain, folded } = await open(
      {},
      {},
      {}
    )
    await show()
    await page.decide(id(0), "saved")
    await elsewhere(1, "dismissed")
    await lookAgain()
    expect(page.state().leaving).not.toBeNull()
    await folded()
    expect(page.state().focus).toEqual({ field: rowOf(id(2)), isIfLost: true })
  })

  test("goes on when a list without the row comes while it folds", async () => {
    const { id, page, show, seen, lookAgain, folded } = await open({}, {})
    await show()
    await page.decide(id(0), "saved")
    await lookAgain()
    expect(page.state().leaving).not.toBeNull()
    expect(seen()).toHaveLength(1)
    await folded()
    expect(page.state().focus).toEqual({ field: rowOf(id(1)), isIfLost: true })
  })

  test("goes up when the Undo of the last one fails", async () => {
    const { id, page, server, show, folded } = await open({}, {})
    await show()
    await page.decide(id(1), "saved")
    await folded()
    server.works = false
    await page.undo()
    expect(page.state().focus).toEqual({ field: rowOf(id(0)), isIfLost: true })
  })
})

test("two that stay in the list: a second tap on either is for nobody", async () => {
  const { id, page, show, status } = await open({}, {})
  await show()
  await page.everywhere()
  const after = (ms: number) => new Promise((done) => setTimeout(done, ms))
  void page.decide(id(0), "saved")
  await after(RESTS_MS - 100)
  void page.decide(id(1), "saved")
  // The rest of the first one ends now, that of the second doesn't.
  await after(200)
  expect(page.decide(id(1), "dismissed")).toBeUndefined()
  await after(RESTS_MS)
  await page.decide(id(1), "dismissed")
  expect(await status(1)).toBe("dismissed")
})

test("its days end with a decision, and start again with Undo", async () => {
  const { id, page, show, settled } = await open({ name: "Lark" })
  await show({ words: "lark" })
  void page.everywhere()
  await settled()
  const leavesAt = () => page.state().rows?.[0]?.leavesAt
  const [row] = page.state().rows ?? []
  if (row) row.leavesAt = new Date()
  await page.decide(id(0), "saved")
  expect(leavesAt()).toBeNull()
  await page.undo()
  expect(leavesAt()).toBeNull()
})
