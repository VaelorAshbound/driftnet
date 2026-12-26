// A lead's own page (DN-73): the lead, what was found, what happened.
import { eq, notInArray } from "drizzle-orm"
import { describe, expect, test, vi } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { leadSightings } from "#/modules/leads/schema.ts"
import { eraseLead } from "#/modules/leads/forget/erase.ts"
import { joinLeads } from "#/modules/leads/join/join.ts"
import { staysFor } from "#/modules/foundation/client.ts"
import {
  HISTORY,
  type LeadPageState,
  NAME,
  SIGHTINGS,
  TRY_AGAIN,
} from "./lead-page.ts"
import { useLeadPage } from "../../../../../test/support/lead-page.ts"

const open = useLeadPage()

/** So many of them, the first one first. */
const each = async (many: number, make: (nth: number) => Promise<unknown>) => {
  for (let nth = 1; nth <= many; nth += 1) await make(nth)
}

describe("opened", () => {
  test("the lead with what was found, and what happened to it", async () => {
    const { see, happens, show } = await open()
    const leadId = await see("1")
    await happens(leadId, "a")
    const { page } = await show(leadId)
    expect(page.state()).toMatchObject({
      lead: { leadId, name: "Quillbrook Ceramics" },
      sightings: { items: [{ text: "Post 1" }], nextCursor: null },
      events: { items: [{ title: "Line a" }], nextCursor: null },
      isGone: false,
      failed: null,
    })
  })

  test("by the address of one that was joined: the one that stays, and who it was", async () => {
    const { db, see, show } = await open()
    const stays = await see("1")
    const goes = await see("2", "https://larkhaven-cafe.example/")
    await joinLeads(db, { leadId: stays, otherId: goes })
    const { page } = await show(goes)
    expect(page.state().lead).toMatchObject({
      leadId: stays,
      joined: [{ leadId: goes, name: "Quillbrook Ceramics" }],
    })
  })

  test("by an address that leads to nobody: it is gone, and nothing is wrong", async () => {
    const { show, report } = await open()
    const { page } = await show(newId<"Lead">())
    expect(page.state()).toMatchObject({
      isGone: true,
      lead: null,
      failed: null,
    })
    expect(report).not.toHaveBeenCalled()
  })

  test("by an address that is no lead's at all: the same", async () => {
    const { show, server } = await open()
    // What our server says to it (VALIDATION_FAILED).
    Object.assign(server, { fails: 2, no: { kind: "wrong" } })
    const { page } = await show("nobody")
    expect(page.state()).toMatchObject({ isGone: true, failed: null })
  })

  test("signed out: to the sign-in page, which leads back here", async () => {
    const { see, show, server, host } = await open()
    const leadId = await see("1")
    host.location.pathname = `/leads/${leadId}`
    server.signedIn = false
    await show(leadId)
    expect(host.location.replace).toHaveBeenCalledOnce()
    expect(String(host.location.replace.mock.calls[0])).toContain(leadId)
  })
})

describe("it didn't come", () => {
  test("says so with the number of the report; again, and it is there", async () => {
    const { see, show, server, report, answers } = await open()
    const leadId = await see("1")
    server.works = false
    const { page } = await show(leadId)
    expect(page.state()).toMatchObject({
      failed: { id: "0193c7d2" },
      lead: null,
    })
    expect(report).toHaveBeenCalledOnce()
    server.works = true
    page.on.tryAgain()
    expect(page.state().failed).toBeNull()
    await answers()
    expect(page.state()).toMatchObject({ failed: null, lead: { leadId } })
  })

  test("without a connection nothing is wrong on our side", async () => {
    const { see, show, server, report, connect } = await open()
    const leadId = await see("1")
    server.works = false
    connect(false)
    const { page } = await show(leadId)
    expect(page.state()).toMatchObject({ offline: true, failed: { id: null } })
    expect(report).not.toHaveBeenCalled()
  })

  test("only what happened: the lead is there, and that part can be asked for again", async () => {
    const { see, happens, show, server, answers } = await open()
    const leadId = await see("1")
    await happens(leadId, "a")
    server.failsAt = "lead.timeline"
    const { page } = await show(leadId)
    expect(page.state()).toMatchObject({
      lead: { leadId },
      events: { items: null, more: "failed" },
    })
    server.failsAt = ""
    page.on.olderEvents()
    await answers()
    expect(page.state().events).toMatchObject({
      items: [{ title: "Line a" }],
      more: "idle",
    })
  })
})

describe("older ones", () => {
  test("come after those that are there, until the last", async () => {
    const { see, happens, show, answers } = await open()
    const leadId = await see("1")
    await each(27, (nth) => see(String(nth)))
    await each(26, (nth) => happens(leadId, String(nth)))
    const { page } = await show(leadId)
    expect(page.state().sightings.items).toHaveLength(25)
    page.on.olderSightings()
    expect(page.state().sightings.more).toBe("busy")
    page.on.olderEvents()
    await answers()
    const { sightings, events } = page.state()
    expect(sightings).toMatchObject({ nextCursor: null, more: "idle" })
    expect(sightings.items?.map(({ itemId }) => itemId)).toEqual(
      Array.from({ length: 27 }, (_, nth) => String(27 - nth))
    )
    expect(events.items).toHaveLength(26)
  })

  test("asked for twice at once, and with none left: one call", async () => {
    const { see, show, server, answers } = await open()
    const leadId = await see("1")
    await each(26, (nth) => see(String(nth)))
    const { page } = await show(leadId)
    server.asked.length = 0
    page.on.olderSightings()
    page.on.olderSightings()
    await answers()
    page.on.olderSightings()
    expect(server.asked).toEqual(["lead.sightings"])
  })

  test("didn't come: those before stay, and it can be asked again", async () => {
    const { see, show, server, answers } = await open()
    const leadId = await see("1")
    await each(26, (nth) => see(String(nth)))
    const { page } = await show(leadId)
    server.works = false
    page.on.olderSightings()
    await answers()
    expect(page.state().sightings).toMatchObject({ more: "failed" })
    expect(page.state().sightings.items).toHaveLength(25)
    server.works = true
    page.on.olderSightings()
    await answers()
    expect(page.state().sightings.items).toHaveLength(26)
  })
})

/** Holds the answers from now on, until it is called. */
function hold(server: { wait: () => Promise<void> | void }) {
  let goOn = () => {}
  const held = new Promise<void>((resolve) => (goOn = resolve))
  server.wait = () => held
  return () => {
    server.wait = () => undefined
    goOn()
  }
}

describe("older ones, while something else happens", () => {
  const items = (page: { state: () => LeadPageState }) =>
    page.state().sightings.items?.map(({ itemId }) => itemId)
  const many = async (count = 27) => {
    const all = await open()
    const leadId = await all.see("1")
    await each(count, (nth) => all.see(String(nth)))
    return { ...all, leadId, ...(await all.show(leadId)) }
  }

  test("the page is read again and answers first: what is new stays, once", async () => {
    const { page, see, server, answers } = await many()
    await see("new")
    const again = hold(server)
    void page.tryAgain()
    const older = hold(server)
    page.on.olderSightings()
    again()
    await vi.waitFor(() => expect(items(page)?.[0]).toBe("new"))
    expect(page.state().sightings.more).toBe("busy")
    older()
    await answers()
    expect(page.state().sightings.more).toBe("idle")
    expect(items(page)).toEqual([
      "new",
      ...Array.from({ length: 27 }, (_, nth) => String(27 - nth)),
    ])
  })

  test("the same with so many new ones that it ends elsewhere: no hole", async () => {
    const { page, see, server, answers } = await many()
    await each(26, (nth) => see(`new ${nth}`))
    const again = hold(server)
    void page.tryAgain()
    const older = hold(server)
    page.on.olderSightings()
    again()
    await vi.waitFor(() => expect(items(page)?.[0]).toBe("new 26"))
    older()
    await answers()
    expect(page.state().sightings.more).toBe("idle")
    expect(items(page)).toHaveLength(25)
    expect(items(page)?.at(-1)).toBe("new 2")
  })

  test("without a connection: nothing is asked", async () => {
    const { page, server, connect } = await many()
    connect(false)
    server.asked.length = 0
    page.on.olderSightings()
    expect(server.asked).toEqual([])
    expect(page.state().sightings.more).toBe("idle")
  })

  test("signed out, and words keep the page here: it can be asked again", async () => {
    const { page, server, answers, host } = await many()
    const leave = staysFor(() => true)
    server.signedIn = false
    page.on.olderSightings()
    await answers()
    expect(host.location.replace).not.toHaveBeenCalled()
    expect(page.state().sightings.more).toBe("idle")
    leave()
    server.signedIn = true
    page.on.olderSightings()
    await answers()
    expect(items(page)).toHaveLength(27)
  })

  test("another lead was joined into it: its posts aren't left out", async () => {
    const { db, see, show, answers, comeBack } = await open()
    const leadId = await see("1")
    // Older than all that the first page holds.
    const otherId = await see("theirs 1", "https://larkhaven-cafe.example/")
    await each(27, (nth) => see(String(nth)))
    const { page } = await show(leadId)
    page.on.olderSightings()
    await answers()
    await joinLeads(db, { leadId, otherId })
    comeBack()
    await answers()
    page.on.olderSightings()
    await answers()
    expect(items(page)).toContain("theirs 1")
    expect(new Set(items(page)).size).toBe(28)
  })
})

describe("where the focus goes, when its button is gone", () => {
  test("Try again: the name; it fails again: that button", async () => {
    const { see, show, server, answers } = await open()
    server.works = false
    const { page } = await show(await see("1"))
    // Nobody asked: it stays where it is.
    expect(page.state().focus).toBeNull()
    page.on.tryAgain()
    expect(page.state().focus).toEqual({ field: NAME })
    await answers()
    await vi.waitFor(() =>
      expect(page.state()).toMatchObject({
        failed: {},
        focus: { field: TRY_AGAIN },
      })
    )
  })

  test("the last older ones: the first of them", async () => {
    const { see, show, answers } = await open()
    const leadId = await see("1")
    await each(26, (nth) => see(String(nth)))
    const { page } = await show(leadId)
    page.on.olderSightings()
    await answers()
    const last = page.state().sightings.items?.at(-1)
    expect(page.state().focus).toEqual({ field: last?.sightingId })
  })

  test("there are more: the button is still there, and keeps it", async () => {
    const { see, show, answers } = await open()
    const leadId = await see("1")
    await each(52, (nth) => see(String(nth)))
    const { page } = await show(leadId)
    page.on.olderSightings()
    await answers()
    expect(page.state().sightings.nextCursor).not.toBeNull()
    expect(page.state().focus).toBeNull()
  })

  test("only the entry you made by hand was left, which isn't shown: the heading", async () => {
    const { db, see, show, answers } = await open()
    const leadId = await see("1")
    await each(26, (nth) => see(String(nth)))
    await db
      .update(leadSightings)
      .set({ facts: { type: "by-hand" }, text: null })
      .where(eq(leadSightings.itemId, "1"))
    const { page } = await show(leadId)
    page.on.olderSightings()
    await answers()
    expect(page.state().focus).toEqual({ field: SIGHTINGS })
  })

  test("the first ones, which didn't come with the rest: their heading", async () => {
    const { see, happens, show, server, answers } = await open()
    const leadId = await see("1")
    await happens(leadId, "a")
    server.failsAt = "lead.timeline"
    const { page } = await show(leadId)
    server.failsAt = ""
    page.on.olderEvents()
    await answers()
    expect(page.state().focus).toEqual({ field: HISTORY })
  })

  test("OK, it was read: the name", async () => {
    const { see, show } = await open()
    const { page } = await show(await see("1"))
    page.on.oldRead()
    expect(page.state()).toMatchObject({
      isOldRead: true,
      focus: { field: NAME },
    })
  })
})

describe("it is gone, and then", () => {
  test("there is no connection, or our server fails: still only gone", async () => {
    const all = await open()
    const { show, server, report, connect, comeBack, answers } = all
    const { page } = await show(newId<"Lead">())
    server.works = false
    comeBack()
    await answers()
    connect(false)
    server.asked.length = 0
    server.works = true
    await all.lookAgain()
    expect(server.asked).toEqual([])
    expect(page.state()).toMatchObject({ isGone: true, failed: null })
    expect(report).not.toHaveBeenCalled()
  })
})

test("signed out before it came, and words keep the page here: it can be asked again", async () => {
  const { see, show, server, host, report } = await open()
  const leadId = await see("1")
  const leave = staysFor(() => true)
  server.signedIn = false
  const { page } = await show(leadId)
  leave()
  expect(host.location.replace).not.toHaveBeenCalled()
  expect(page.state()).toMatchObject({ lead: null, failed: { id: null } })
  expect(report).not.toHaveBeenCalled()
})

describe("you come back to it", () => {
  test("only what happened doesn't come: the old lines stay, and it says no", async () => {
    const { see, happens, show, server } = await open()
    const leadId = await see("1")
    await happens(leadId, "a")
    const { page } = await show(leadId)
    server.failsAt = "lead.timeline"
    expect(await page.tryAgain()).toBe(false)
    expect(page.state().events).toMatchObject({
      items: [{ title: "Line a" }],
      more: "idle",
    })
  })

  test("in another tab of the browser: nothing is asked", async () => {
    const { see, show, server, host, lookAgain } = await open()
    await show(await see("1"))
    server.asked.length = 0
    host.document.visibilityState = "hidden"
    await lookAgain()
    expect(server.asked).toEqual([])
  })

  test("what is new is on top, and the older ones stay", async () => {
    const { see, show, answers, comeBack } = await open()
    const leadId = await see("1")
    await each(27, (nth) => see(String(nth)))
    const { page } = await show(leadId)
    page.on.olderSightings()
    await answers()
    await see("new")
    comeBack()
    await answers()
    const { items, nextCursor } = page.state().sightings
    expect(items?.map(({ itemId }) => itemId)).toEqual([
      "new",
      ...Array.from({ length: 27 }, (_, nth) => String(27 - nth)),
    ])
    expect(nextCursor).toBeNull()
  })

  test("the old ones were taken out meanwhile: they go here too", async () => {
    const { db, see, show, answers, comeBack } = await open()
    const leadId = await see("1")
    await each(27, (nth) => see(String(nth)))
    const { page } = await show(leadId)
    page.on.olderSightings()
    await answers()
    const newest = ["27", "26", "25"]
    await db
      .delete(leadSightings)
      .where(notInArray(leadSightings.itemId, newest))
    comeBack()
    await answers()
    const { items } = page.state().sightings
    expect(items?.map(({ itemId }) => itemId)).toEqual(newest)
  })

  test("so many are new that some would be missing between: only the newest", async () => {
    const { see, show, answers, comeBack } = await open()
    const leadId = await see("1")
    await see("2")
    const { page } = await show(leadId)
    await each(26, (nth) => see(`new ${nth}`))
    comeBack()
    await answers()
    const { items, nextCursor } = page.state().sightings
    expect(items).toHaveLength(25)
    expect(items?.at(-1)?.itemId).toBe("new 2")
    expect(nextCursor).not.toBeNull()
  })

  test("it doesn't come: what was there stays", async () => {
    const { see, show, server, answers, comeBack } = await open()
    const leadId = await see("1")
    const { page } = await show(leadId)
    server.works = false
    comeBack()
    await answers()
    expect(page.state()).toMatchObject({ lead: { leadId }, failed: null })
  })

  test("deleted meanwhile: it is gone", async () => {
    const { db, see, show, answers, comeBack } = await open()
    const leadId = await see("1")
    const { page } = await show(leadId)
    await eraseLead(
      { db, hashKey: () => "made up" },
      { leadId, isByRequest: false }
    )
    comeBack()
    await answers()
    expect(page.state()).toMatchObject({ isGone: true, lead: null })
  })

  test("without a connection nothing is asked", async () => {
    const { see, show, server, connect, comeBack } = await open()
    const { page } = await show(await see("1"))
    connect(false)
    server.asked.length = 0
    comeBack()
    expect(server.asked).toEqual([])
    expect(page.state()).toMatchObject({ offline: true, isGone: false })
  })
})

test("left before the answer: it is for nobody", async () => {
  const { see, server, show, answers } = await open()
  const leadId = await see("1")
  const { page, stop } = await show(leadId)
  const { lead } = page.state()
  await see("2")
  void page.tryAgain()
  stop()
  await answers()
  expect(page.state().lead).toBe(lead)
  expect(server.asked.length).toBeGreaterThan(2)
})
