import { inArray } from "drizzle-orm"
import { describe, expect, test, vi } from "vite-plus/test"
import { useLeadsPage } from "#test/support/leads-page.ts"
import { leads } from "../../schema.ts"
import { LIST } from "./leads-page.ts"

// DN-69: the Leads tab when things happen at the same time. The rest of what
// it does: leads-page.test.ts.
const open = useLeadsPage()
const many = (count: number) => Array<object>(count).fill({})

describe("a page and a look at the same time", () => {
  test("the page is dropped when the list was asked for again meanwhile", async () => {
    const { page, server, show, seen } = await open(...many(30))
    await show()
    let answer = () => {}
    const slow = new Promise<void>((done) => (answer = done))
    server.wait = () => slow
    const more = page.showMore()
    await page.showMore()
    server.wait = () => undefined
    await page.open({ view: "saved", sourceId: "", words: "" })
    answer()
    await more
    expect(seen()).toEqual([])
    expect(page.state().more).toBe("idle")
  })

  test("lose nobody when more came than fit", async () => {
    const { add, page, server, show, seen, comeBack } = await open(...many(30))
    await show()
    for (let nth = 0; nth < 40; nth += 1) await add({}, -1 - nth)
    let answer = () => {}
    const slow = new Promise<void>((done) => (answer = done))
    // The look is under way when the end of the list comes near, and is
    // answered first.
    comeBack()
    server.wait = () => slow
    const more = page.showMore()
    await vi.waitUntil(() => page.state().rows?.[0]?.name === "Lead 70")
    answer()
    await more
    server.wait = () => undefined
    expect(page.state().more).toBe("idle")
    while (page.state().nextCursor) await page.showMore()
    expect(new Set(seen()).size).toBe(70)
    expect(seen()).toHaveLength(70)
  })
})

describe("new ones while you read further down", () => {
  test("more than fit: what you read stays, and they wait", async () => {
    const { add, ids, page, host, show, seen, comeBack } = await open(
      ...many(25)
    )
    await show()
    host.scrollY = 500
    for (let nth = 0; nth < 26; nth += 1) await add({}, -1 - nth)
    comeBack()
    await vi.waitUntil(() => page.state().held)
    expect(seen()).toEqual(ids)
    page.showNew()
    expect(page.state()).toMatchObject({ held: null, unseen: 0 })
    expect(seen()).toHaveLength(25)
    expect(seen()).not.toContain(ids[0])
    while (page.state().nextCursor) await page.showMore()
    expect(new Set(seen()).size).toBe(51)
  })

  test("while they wait, older ones still join what you read", async () => {
    const { add, ids, page, host, show, seen, comeBack } = await open(
      ...many(30)
    )
    await show()
    host.scrollY = 500
    for (let nth = 0; nth < 26; nth += 1) await add({}, -1 - nth)
    comeBack()
    await vi.waitUntil(() => page.state().held)
    await page.showMore()
    expect(seen()).toEqual(ids)
    page.showNew()
    while (page.state().nextCursor) await page.showMore()
    expect(new Set(seen()).size).toBe(56)
  })

  test("wait over the list until you ask for them", async () => {
    const { add, ids, page, host, show, seen, comeBack } = await open({}, {})
    await show()
    host.scrollY = 500
    const first = await add({}, -1)
    comeBack()
    await vi.waitUntil(() => page.state().unseen === 1)
    expect(seen()).toEqual(ids)
    const second = await add({}, -2)
    comeBack()
    await vi.waitUntil(() => page.state().unseen === 2)
    expect(seen()).toEqual(ids)
    page.showNew()
    expect(seen()).toEqual([second, first, ...ids])
    expect(host.scrollTo).toHaveBeenCalledWith({ top: 0 })
    expect(page.state().focus).toEqual({ field: LIST })
  })

  test("the one you read first is gone: the rest are still not new", async () => {
    const { db, ids, page, host, show, seen, comeBack } = await open({}, {})
    await show()
    host.scrollY = 500
    await db
      .update(leads)
      .set({ status: "dismissed" })
      .where(inArray(leads.id, ids.slice(0, 1)))
    comeBack()
    await vi.waitUntil(() => page.state().rows?.length === 1)
    expect(page.state().unseen).toBe(0)
    expect(seen()).toEqual(ids.slice(1))
  })
})

describe("two screens for a moment, while a finger swipes to the tab", () => {
  test("the first one to go leaves the other its answers", async () => {
    const { ids, page, watch, settled, seen } = await open({})
    const beside = watch()
    watch()
    beside()
    await settled()
    expect(seen()).toEqual(ids)
    page.showNew()
    expect(page.state().focus).toEqual({ field: LIST })
  })

  test("the one that stays still looks again when it is asked to", async () => {
    const { watch, settled, server, lookAgain } = await open({})
    const beside = watch()
    watch()
    beside()
    await settled()
    server.asked.length = 0
    expect(await lookAgain()).toBe(true)
    expect(server.asked).toContain("lead.list")
  })

  test("nobody looks: nothing is asked for", async () => {
    const { host, server, comeBack, show } = await open({})
    await show()
    server.asked.length = 0
    host.document.visibilityState = "hidden"
    comeBack()
    expect(server.asked).toEqual([])
  })
})
