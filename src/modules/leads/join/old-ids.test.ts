import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  addLeadEvent,
  moveLead,
  readLeadChanges,
  readSightings,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import type { LeadId, LeadStatus } from "../contract.ts"
import { lockBoth } from "../lock.ts"
import {
  leadEvents,
  leadKeys,
  leadNotes,
  leads,
  leadSightings,
} from "../schema.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
const access = { hashKey: () => "made up", sources: [map] }
const { lead: procedures, note, same } = leadsRouter(access)

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})
const context = () => ownersCall({ db })
const get = (leadId: LeadId) =>
  call(procedures.get, { leadId }, { context: context() })
/** What `same.join` will do. */
async function join(leadId: LeadId, joinedId: LeadId) {
  await db
    .update(leads)
    .set({ mergedIntoId: leadId })
    .where(eq(leads.id, joinedId))
  await db.update(leads).set({ version: 2 }).where(eq(leads.id, leadId))
  for (const table of [leadKeys, leadSightings, leadNotes, leadEvents])
    await db.update(table).set({ leadId }).where(eq(table.leadId, joinedId))
}

const JUNE = (day: number) => new Date(Date.UTC(2026, 5, day))
async function find(name: string, more: object = {}): Promise<LeadId> {
  const [answer] = await recordSightings({ db, leads: access }, map, [
    SightingInput.parse({
      itemId: name,
      seenAt: JUNE(1),
      kind: "business",
      name,
      facts: { type: "place" },
      ...more,
    }),
  ])
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}
const site = (name: string) => ({ website: `https://${name}.example/` })
const rowOf = async (leadId: LeadId) => {
  const [row] = await db.select().from(leads).where(eq(leads.id, leadId))
  if (!row) throw new Error("gone")
  return row
}

describe("the old id keeps working", () => {
  let one: LeadId
  let two: LeadId
  beforeEach(async () => {
    one = await find("One", { ...site("one"), itemId: "one" })
    two = await find("Two", { ...site("two"), itemId: "two" })
    await join(one, two)
  })

  test("in every function for other modules", async () => {
    const page = await readSightings(db, two, {})
    expect(page.items).toHaveLength(2)
    expect(page).toEqual(await readSightings(db, one, {}))
    const move = {
      leadId: two,
      to: "talking",
      by: "inbox",
      at: JUNE(2),
    } as const
    expect(await moveLead(db, move)).toMatchObject({ ok: true, changed: true })
    expect((await rowOf(one)).status).toBe("talking")
    expect((await rowOf(two)).status).toBe("new")
    const event = {
      leadId: two,
      type: "inbox.reply",
      key: "1",
      at: JUNE(2),
      title: "They replied",
    } as const
    expect(await addLeadEvent(db, event)).toEqual({ ok: true, isNew: true })
    expect(await addLeadEvent(db, event)).toEqual({ ok: true, isNew: false })
    const { items } = await call(
      procedures.timeline,
      { leadId: one },
      { context: context() }
    )
    expect(items.map(({ title }) => title)).toEqual(["They replied", "Talking"])
  })

  test("the log names the one that stayed", async () => {
    const on = { context: context() }
    const logs = captureLogs()
    const move = { leadId: two, by: "inbox", at: JUNE(2) } as const
    await moveLead(db, { ...move, to: "talking" })
    await call(
      procedures.setStatus,
      { leadId: two, status: "dismissed", expectedVersion: 3 },
      on
    )
    await moveLead(db, { ...move, to: "won" })
    await call(
      procedures.update,
      { leadId: two, patch: { name: "Mine" }, expectedVersion: 4 },
      on
    )
    const noteId = newId<"Note">()
    const first = { leadId: two, noteId, text: "One", expectedVersion: 0 }
    await call(note.save, first, on)
    expect(logs.lines.map(({ event, leadId }) => [event, leadId])).toEqual([
      ["leads.lead.moved", one],
      ["leads.lead.moved", one],
      ["leads.move.refused", one],
      ["leads.lead.updated", one],
      ["leads.note.saved", one],
    ])
  })

  test("another website: the joined one's stays recognised", async () => {
    await call(
      procedures.update,
      { leadId: one, patch: { website: "new.example" }, expectedVersion: 2 },
      { context: context() }
    )
    expect(await find("Two again", { ...site("two"), itemId: "2b" })).toBe(one)
    expect(await find("New", { ...site("new"), itemId: "n" })).toBe(one)
    expect(await find("Else", { ...site("one"), itemId: "e" })).not.toBe(one)
  })

  test("in every procedure", async () => {
    const on = { context: context() }
    expect((await get(two)).leadId).toBe(one)
    const asked = { leadId: two }
    expect((await call(procedures.sightings, asked, on)).items).toHaveLength(2)
    expect((await call(procedures.timeline, asked, on)).items).toEqual([])
    const saved: { status: LeadStatus; expectedVersion: number } = {
      status: "saved",
      expectedVersion: 2,
    }
    await call(procedures.setStatus, { ...asked, ...saved }, on)
    await call(
      procedures.update,
      { ...asked, patch: { name: "Mine" }, expectedVersion: 3 },
      on
    )
    expect(await rowOf(one)).toMatchObject({
      status: "saved",
      name: "Mine",
      version: 4,
    })
    const noteId = newId<"Note">()
    const first = { noteId, text: "One", expectedVersion: 0 }
    await call(note.save, { ...asked, ...first }, on)
    // The page has the new id by now.
    await call(
      note.save,
      { leadId: one, noteId, text: "Two", expectedVersion: 1 },
      on
    )
    await call(note.remove, { noteId, isRemoved: true }, on)
    const three = await find("Three")
    expect(await call(same.refuse, { ...asked, otherId: three }, on)).toEqual({
      changed: true,
    })
    expect(
      await call(same.refuse, { leadId: one, otherId: three }, on)
    ).toEqual({ changed: false })
    expect(await call(same.refuse, { ...asked, otherId: one }, on)).toEqual({
      changed: false,
    })
  })

  test("an entry sent again answers with the one that stayed", async () => {
    const entry = { entryId: newId<"Entry">(), name: "By hand" }
    const send = () => call(procedures.add, entry, { context: context() })
    const { leadId } = await send()
    await join(one, leadId)
    expect(await send()).toEqual({ result: "added", leadId: one })
    // Gone by now: as it was answered.
    await db.delete(leads)
    expect(await send()).toEqual({ result: "added", leadId })
  })

  test("two are locked in the order they were made, whatever their ids", async () => {
    const at = (id: LeadId, createdAt: Date) =>
      db.update(leads).set({ createdAt }).where(eq(leads.id, id))
    const three = await find("Three")
    await at(one, JUNE(2))
    await at(three, JUNE(1))
    for (const pair of [
      [one, three],
      [three, one],
    ] as const) {
      const both = await db.transaction((tx) => lockBoth(tx, ...pair))
      expect(both.map(({ id }) => id)).toEqual([three, one])
    }
  })

  test("no list, count or change shows the joined one", async () => {
    await db.update(leads).set({ changedAt: new Date(0) })
    const { leads: changed } = await readLeadChanges(db, { cursor: null })
    expect(changed.map(({ leadId }) => leadId)).toEqual([one])
    const overview = await call(procedures.overview, undefined, {
      context: context(),
    })
    expect(overview.counts.new).toBe(1)
    const search = { view: "new", search: "Two" } as const
    expect(
      (await call(procedures.list, search, { context: context() })).items
    ).toEqual([])
  })

  test("what a source finds of either is of the one that stayed, and remembers whose it was", async () => {
    // Its own item with something new, and another item of its site.
    const profile = { network: "bluesky", account: "two" }
    const again = { ...site("two"), itemId: "two", seenAt: JUNE(5), profile }
    expect(await find("Two", again)).toBe(one)
    expect(await find("Two again", { ...site("two"), itemId: "2b" })).toBe(one)
    expect(await find("One again", { ...site("one"), itemId: "1b" })).toBe(one)
    const sightings = await db.select().from(leadSightings)
    expect(
      Object.fromEntries(
        sightings.map(({ itemId, cameWithId }) => [itemId, cameWithId])
      )
    ).toEqual({ one, "1b": one, two, "2b": two })
    const [key] = await db
      .select()
      .from(leadKeys)
      .where(eq(leadKeys.type, "profile"))
    expect(key).toMatchObject({ leadId: one, cameWithId: two })
    expect((await rowOf(two)).lastSeenAt).toEqual(JUNE(1))
    expect((await rowOf(one)).lastSeenAt).toEqual(JUNE(5))
  })
})
