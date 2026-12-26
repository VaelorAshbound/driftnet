import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { asc, eq } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  addLeadEvent,
  moveLead,
  readLead,
  readLeadChanges,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { callOf, ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import type { LeadId, LeadStatus } from "../contract.ts"
import {
  leadEvents,
  leadJoins,
  leadKeys,
  leadNotes,
  leadNotSame,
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
const on = () => ({ context: ownersCall({ db }) })
const join = (leadId: LeadId, otherId: LeadId) =>
  call(same.join, { leadId, otherId }, on())
const takeApart = (joinedId: LeadId) => call(same.takeApart, { joinedId }, on())
const get = (leadId: LeadId) => call(procedures.get, { leadId }, on())
const write = (leadId: LeadId, text: string) =>
  call(
    note.save,
    { leadId, noteId: newId<"Note">(), text, expectedVersion: 0 },
    on()
  )
const versionOf = async (leadId: LeadId) => (await get(leadId)).version
const setStatus = async (leadId: LeadId, status: LeadStatus) =>
  call(
    procedures.setStatus,
    { leadId, status, expectedVersion: await versionOf(leadId) },
    on()
  )
const update = async (leadId: LeadId, patch: object) =>
  call(
    procedures.update,
    { leadId, patch, expectedVersion: await versionOf(leadId) },
    on()
  )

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
const profile = { network: "hacker-news", account: "jordansample" }

const rowOf = async (leadId: LeadId) => {
  const [row] = await db.select().from(leads).where(eq(leads.id, leadId))
  if (!row) throw new Error("gone")
  return row
}
/** A lead and all that belongs to it, but for what always moves on. */
async function allOf(leadId: LeadId) {
  const {
    version: _,
    changedAt: __,
    takenApartAt: ___,
    ...row
  } = await rowOf(leadId)
  const rows = await Promise.all(
    [leadKeys, leadSightings, leadNotes, leadEvents].map((table) =>
      db
        .select()
        .from(table)
        .where(eq(table.leadId, leadId))
        .orderBy(asc(table.id))
    )
  )
  return { row, rows }
}

describe("same.takeApart", () => {
  test("both are as before, field by field", async () => {
    const one = await find("One", { category: "bakery", seenAt: JUNE(4) })
    const two = await find("Two", {
      ...site("two"),
      category: "cafe",
      country: "DE",
      seenAt: JUNE(9),
      profile,
    })
    await write(one, "Of one")
    await write(two, "Of two")
    await moveLead(db, {
      leadId: two,
      to: "contacted",
      by: "outreach",
      at: JUNE(3),
    })
    await setStatus(two, "dismissed")
    const before = [await allOf(one), await allOf(two)]
    const versions = [await versionOf(one), await versionOf(two)]
    await join(one, two)
    const joined = await versionOf(one)
    expect(await takeApart(two)).toEqual({ changed: true })
    expect([await allOf(one), await allOf(two)]).toEqual(before)
    expect((await rowOf(two)).status).toBe("dismissed")
    for (const leadId of [one, two]) {
      const { version, takenApartAt } = await rowOf(leadId)
      expect(version).toBe(joined + 1)
      expect(version).toBeGreaterThan(Math.max(...versions))
      expect(takenApartAt).toBeInstanceOf(Date)
      expect(await readLead(db, leadId)).toMatchObject({
        lead: { leadId },
        formerIds: [],
      })
    }
    expect(await db.$count(leadJoins)).toBe(0)
    expect((await get(one)).joined).toEqual([])
  })

  test("a link that could lead anywhere doesn't become its website", async () => {
    const profile = { network: "forum", account: "jordansample" }
    const one = await find("One")
    const two = await find("Two", { profile })
    await find("Two, again", { profile, website: "https://bit.ly/abc" })
    await join(one, two)
    await takeApart(two)
    expect((await get(two)).website).toBeNull()
  })

  test("both are in the list and among the changes again", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    await join(one, two)
    await takeApart(two)
    const { items } = await call(procedures.list, { view: "new" }, on())
    expect(items.map(({ name }) => name).toSorted()).toEqual(["One", "Two"])
    const old = new Date("2026-06-01")
    const changed = await db.select({ at: leads.changedAt }).from(leads)
    for (const { at } of changed) expect(at > old).toBe(true)
    await db.update(leads).set({ changedAt: old })
    const changes = await readLeadChanges(db, { cursor: null })
    expect(changes.leads).toHaveLength(2)
  })

  test("the question doesn't come back, and it can be joined again", async () => {
    const one = await find("One", { ...site("one"), profile })
    const two = await find("Two", { ...site("two"), profile })
    expect((await get(one)).questions).toHaveLength(1)
    await join(one, two)
    await takeApart(two)
    expect((await get(one)).questions).toEqual([])
    expect((await get(two)).questions).toEqual([])
    // They changed their mind.
    expect(await join(one, two)).toMatchObject({ leadId: one })
    expect((await get(one)).questions).toEqual([])
    expect(await takeApart(two)).toEqual({ changed: true })
    expect(await db.$count(leadNotSame)).toBe(1)
    expect((await get(two)).questions).toEqual([])
  })

  test("not joined, or taken apart already: nothing changes", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    expect(await takeApart(one)).toEqual({ changed: false })
    await join(one, two)
    const before = await rowOf(one)
    expect(await takeApart(one)).toEqual({ changed: false })
    expect(await rowOf(one)).toEqual(before)
    await takeApart(two)
    const after = [await rowOf(one), await rowOf(two)]
    expect(await takeApart(two)).toEqual({ changed: false })
    expect([await rowOf(one), await rowOf(two)]).toEqual(after)
    await expect(takeApart(newId<"Lead">())).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
  })

  test("no other lead changes with it", async () => {
    const other = await find("Other", { ...site("other"), profile })
    const [one, two] = [await find("One"), await find("Two", site("two"))]
    await join(one, two)
    const before = [await rowOf(other), await allOf(other)]
    await takeApart(two)
    expect([await rowOf(other), await allOf(other)]).toEqual(before)
  })

  test("nobody but the owner", async () => {
    const two = await find("Two")
    await expect(
      call(same.takeApart, { joinedId: two }, { context: callOf({ db }) })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" })
  })

  test("logged once, with ids only", async () => {
    const [one, two] = [await find("Marked one"), await find("Marked two")]
    await join(one, two)
    const logs = captureLogs()
    await takeApart(two)
    await takeApart(two)
    expect(
      logs.lines.filter(({ event }) => event === "leads.lead.taken-apart")
    ).toHaveLength(1)
    logs.expectLogged("leads.lead.taken-apart", {
      level: "info",
      leadId: one,
      joinedId: two,
    })
    expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
  })
})

describe("what came since", () => {
  let one: LeadId
  let two: LeadId
  beforeEach(async () => {
    one = await find("One", { ...site("one"), itemId: "one" })
    two = await find("Two", { ...site("two"), itemId: "two" })
    await join(one, two)
  })

  test("what the owner did stays with the one that stayed", async () => {
    await write(two, "Since")
    await setStatus(two, "saved")
    await update(two, { name: "Mine", kind: "person" })
    await takeApart(two)
    expect(await rowOf(one)).toMatchObject({
      name: "Mine",
      kind: "person",
      status: "saved",
      ...site("one"),
    })
    expect(await rowOf(two)).toMatchObject({
      name: "Two",
      kind: "business",
      status: "new",
    })
    expect((await get(one)).notes.map(({ text }) => text)).toEqual(["Since"])
    expect((await get(two)).notes).toEqual([])
  })

  test("a sighting goes with whose site or item it is", async () => {
    await find("", { itemId: "two", name: "Two", seenAt: JUNE(5) })
    await find("Two b", { ...site("two"), seenAt: JUNE(7) })
    await find("One b", { ...site("one"), seenAt: JUNE(3) })
    await takeApart(two)
    const names = async (leadId: LeadId) =>
      (await get(leadId)).sightings.items.map(({ name }) => name)
    expect(await names(one)).toEqual(["One b", "One"])
    expect(await names(two)).toEqual(["Two b", "Two"])
    expect((await rowOf(one)).lastSeenAt).toEqual(JUNE(3))
    expect((await rowOf(two)).lastSeenAt).toEqual(JUNE(7))
    // And from now on each has its own.
    expect(await find("Two c", site("two"))).toBe(two)
    expect(await find("One c", site("one"))).toBe(one)
  })

  test("a message went to both", async () => {
    await moveLead(db, {
      leadId: one,
      to: "contacted",
      by: "outreach",
      at: JUNE(8),
    })
    await takeApart(two)
    const contact = { contactedAt: JUNE(8), contactedBy: "outreach" }
    expect(await rowOf(one)).toMatchObject({ status: "contacted", ...contact })
    expect(await rowOf(two)).toMatchObject({ status: "new", ...contact })
  })

  test("an event stays where it was written", async () => {
    await addLeadEvent(db, {
      leadId: two,
      type: "inbox.reply",
      key: "1",
      at: JUNE(2),
      title: "They replied",
    })
    await takeApart(two)
    const titles = async (leadId: LeadId) =>
      (await call(procedures.timeline, { leadId }, on())).items.map(
        ({ title }) => title
      )
    expect(await titles(one)).toEqual(["They replied"])
    expect(await titles(two)).toEqual([])
  })

  test("a page of either from before is out of date", async () => {
    const seen = await versionOf(two)
    await takeApart(two)
    for (const leadId of [one, two])
      await expect(
        call(
          procedures.setStatus,
          { leadId, status: "saved", expectedVersion: seen },
          on()
        )
      ).rejects.toMatchObject({ code: "CONFLICT" })
  })
})

describe("what a source said since", () => {
  const facts = { category: "cafe", country: "FR" }

  test("of the joined one goes with it", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    await join(one, two)
    const said = { ...site("two"), ...facts }
    expect(await find("Two", { ...said, seenAt: JUNE(3) })).toBe(one)
    expect(await rowOf(one)).toMatchObject(said)
    await takeApart(two)
    const nothing = { website: null, category: null, country: null }
    expect(await rowOf(one)).toMatchObject(nothing)
    expect(await rowOf(two)).toMatchObject(said)
    expect(await find("Another", site("two"))).toBe(two)
  })

  test("of the one that stayed, which showed the other's", async () => {
    const one = await find("One")
    const theirs = { ...site("two"), country: "DE", category: "bakery" }
    const two = await find("Two", theirs)
    await join(one, two)
    const said = { ...site("one"), ...facts }
    await find("One", { ...said, seenAt: JUNE(3) })
    // What it says later doesn't count before what it said first.
    await find("One, later", { ...site("one"), country: "IT" })
    expect(await rowOf(one)).toMatchObject(theirs)
    await takeApart(two)
    expect(await rowOf(one)).toMatchObject(said)
    expect(await find("Another", site("one"))).toBe(one)
  })

  test("of the joined one, after another was joined too", async () => {
    const [a, b, c] = [
      await find("A"),
      await find("B", { profile }),
      await find("C"),
    ]
    await join(a, b)
    await join(a, c)
    const found = { ...site("b"), category: "cafe", country: "FR" }
    await find("B", { profile, ...found, seenAt: JUNE(2) })
    expect(await rowOf(a)).toMatchObject(found)
    await takeApart(b)
    const nothing = { website: null, category: null, country: null }
    expect(await rowOf(a)).toMatchObject(nothing)
    expect(await rowOf(b)).toMatchObject(found)
    await takeApart(c)
    expect(await rowOf(a)).toMatchObject(nothing)
  })

  test("the site that the owner had given: it is the joined one's", async () => {
    const one = await find("One")
    const two = await find("Two", { profile })
    await join(one, two)
    await update(one, site("two"))
    await find("Two", { profile, ...site("two"), seenAt: JUNE(2) })
    await takeApart(two)
    expect((await rowOf(one)).website).toBeNull()
    expect(await rowOf(two)).toMatchObject(site("two"))
    expect(await find("x", site("two"))).toBe(two)
  })

  test("but no website for one that the owner took it from", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    await join(one, two)
    await update(one, { website: null })
    await find("One", { ...site("one"), seenAt: JUNE(3) })
    await takeApart(two)
    expect(await rowOf(one)).toMatchObject({
      website: null,
      hasNoWebsite: true,
    })
  })

  test("of the last in a row: also gone from the one in the middle", async () => {
    const [a, b, c] = [await find("A"), await find("B"), await find("C")]
    await join(b, c)
    await join(a, b)
    await find("C", { ...facts, seenAt: JUNE(3) })
    await takeApart(b)
    expect(await rowOf(a)).toMatchObject({ category: null, country: null })
    expect(await rowOf(b)).toMatchObject(facts)
    await takeApart(c)
    expect(await rowOf(b)).toMatchObject({ category: null, country: null })
    expect(await rowOf(c)).toMatchObject(facts)
  })
})

describe("the website", () => {
  test("a wrong one, put right: it is still the joined one's", async () => {
    const [one, two] = [await find("One"), await find("Two", site("two"))]
    await join(one, two)
    await update(one, site("wrong"))
    await update(one, site("two"))
    await takeApart(two)
    expect((await rowOf(one)).website).toBeNull()
    expect(await find("Another", site("two"))).toBe(two)
  })

  test("one it had long ago, and the joined one has now, is theirs", async () => {
    const one = await find("One", site("two"))
    await update(one, site("one"))
    const two = await find("Two", site("two"))
    await join(one, two)
    await update(one, site("two"))
    await takeApart(two)
    expect((await rowOf(one)).website).toBe(site("one").website)
    expect(await find("Another", site("two"))).toBe(two)
  })

  test("one that the joined one had left before stays where it was given", async () => {
    const [one, two] = [await find("One"), await find("Two", site("two"))]
    await update(two, site("new"))
    await join(one, two)
    await update(one, site("two"))
    await takeApart(two)
    expect((await rowOf(one)).website).toBe(site("two").website)
    expect(await find("Another", site("two"))).toBe(one)
    expect(await find("More", site("new"))).toBe(two)
  })

  test("a wrong one, put right: it is still its own", async () => {
    const one = await find("One", site("one"))
    const two = await find("Two", { email: "jordan@example.com" })
    // By now it is a hint of the other one.
    await find("Two", { ...site("one"), seenAt: JUNE(3) })
    await join(one, two)
    await update(one, site("wrong"))
    await update(one, site("one"))
    await takeApart(two)
    expect((await rowOf(one)).website).toBe(site("one").website)
    expect(await find("Another", site("one"))).toBe(one)
  })

  test("a new one stays with the one that stayed", async () => {
    const one = await find("One", site("one"))
    const two = await find("Two", site("two"))
    await join(one, two)
    await update(one, site("new"))
    await takeApart(two)
    expect(await rowOf(one)).toMatchObject(site("new"))
    expect(await rowOf(two)).toMatchObject(site("two"))
    expect(await find("b", site("new"))).toBe(one)
    expect(await find("c", site("two"))).toBe(two)
    expect(await find("d", site("one"))).not.toBe(one)
  })

  test("the joined one is recognised by its own again", async () => {
    const one = await find("One")
    const two = await find("Two", site("two"))
    await join(one, two)
    // It had shown the other's. Now that only asks.
    await update(one, site("new"))
    expect(await find("a", site("two"))).not.toBe(one)
    await db.delete(leads).where(eq(leads.name, "a"))
    await takeApart(two)
    expect(await rowOf(two)).toMatchObject(site("two"))
    expect(await find("b", site("two"))).toBe(two)
  })

  test("unless another lead has it by now", async () => {
    const one = await find("One")
    const two = await find("Two", site("two"))
    await join(one, two)
    await update(one, site("new"))
    const other = await find("Other", site("two"))
    await takeApart(two)
    expect(await rowOf(two)).toMatchObject(site("two"))
    expect(await find("b", site("two"))).toBe(other)
  })

  test("the other's, chosen by the owner, goes back with it", async () => {
    const one = await find("One", site("one"))
    const two = await find("Two", site("two"))
    await join(one, two)
    await update(one, { website: "https://two.example/shop" })
    await takeApart(two)
    expect(await rowOf(one)).toMatchObject(site("one"))
    expect(await rowOf(two)).toMatchObject(site("two"))
    expect(await find("b", site("one"))).toBe(one)
    expect(await find("c", site("two"))).toBe(two)
  })

  test("one that was taken away stays away", async () => {
    const one = await find("One", site("one"))
    await update(one, { website: null })
    const two = await find("Two", site("two"))
    await join(one, two)
    expect((await rowOf(one)).website).toBeNull()
    await takeApart(two)
    expect(await rowOf(one)).toMatchObject({
      website: null,
      hasNoWebsite: true,
    })
  })
})

describe("what each is recognised by", () => {
  test("a site that only asked still only asks", async () => {
    const other = { network: "hacker-news", account: "example-studio" }
    const one = await find("One", { profile })
    const two = await find("Two", { profile: other })
    // Known by their profiles: a site that is said later is a hint.
    await find("One", { profile, ...site("one"), seenAt: JUNE(2) })
    await find("Two", { profile: other, ...site("two"), seenAt: JUNE(2) })
    const before = [await allOf(one), await allOf(two)]
    await join(one, two)
    await takeApart(two)
    expect([await allOf(one), await allOf(two)]).toEqual(before)
    expect(await find("x", site("one"))).not.toBe(one)
    expect(await find("y", site("two"))).not.toBe(two)
  })
})

describe("more than two", () => {
  test.each([
    ["the middle one first: the last goes along", ["B", "C"]],
    ["the last one first", ["C", "B"]],
  ])("%s, and each is as before", async (_, order) => {
    const [a, b, c] = [
      await find("A", { category: "cafe" }),
      await find("B", { ...site("b"), profile, country: "DE" }),
      await find("C", { ...site("c"), profile, category: "bakery" }),
    ]
    await setStatus(b, "saved")
    await write(c, "Of C")
    const before = [await allOf(a), await allOf(b), await allOf(c)]
    // C into B, and B with it into A.
    await join(b, c)
    await join(a, b)
    expect((await rowOf(c)).mergedIntoId).toBe(a)
    for (const name of order)
      expect(await takeApart(name === "B" ? b : c)).toEqual({ changed: true })
    expect([await allOf(a), await allOf(b), await allOf(c)]).toEqual(before)
    for (const id of [a, b, c]) expect((await get(id)).questions).toEqual([])
  })

  test("what is in the one that goes stays in it", async () => {
    const [a, b, c] = [await find("A"), await find("B"), await find("C")]
    await join(b, c)
    await join(a, b)
    await takeApart(b)
    expect((await rowOf(c)).mergedIntoId).toBe(b)
    expect((await get(b)).joined.map(({ name }) => name)).toEqual(["C"])
    expect((await get(a)).joined).toEqual([])
  })

  test("the one in the middle of the row had chosen a site of the last", async () => {
    const [a, b, c] = [
      await find("A"),
      await find("B", site("b")),
      await find("C", site("c")),
    ]
    await join(b, c)
    await join(a, b)
    await update(a, { website: "https://c.example/shop" })
    await takeApart(c)
    // What it would show with B alone.
    expect(await rowOf(a)).toMatchObject(site("b"))
    expect(await find("x", site("c"))).toBe(c)
    expect(await find("y", site("b"))).toBe(a)
    await takeApart(b)
    expect((await rowOf(a)).website).toBeNull()
    expect(await find("z", site("b"))).toBe(b)
  })

  test("both in one lead: what was only theirs goes, one by one", async () => {
    const [a, b, c] = [await find("A"), await find("B"), await find("C")]
    await setStatus(b, "saved")
    await setStatus(c, "contacted")
    await join(a, b)
    await join(a, c)
    await takeApart(b)
    expect((await rowOf(a)).status).toBe("contacted")
    await takeApart(c)
    expect((await rowOf(a)).status).toBe("new")
  })

  test("a site that two of them show stays with whose it is", async () => {
    const [a, b, c] = [
      await find("A", site("a")),
      await find("B", site("b")),
      await find("C"),
    ]
    // Said later, and B is known by it already: C only shows it.
    await find("C", { ...site("b"), seenAt: JUNE(2) })
    await join(a, b)
    await join(a, c)
    await takeApart(c)
    expect(await rowOf(c)).toMatchObject(site("b"))
    await takeApart(b)
    expect(await find("x", site("b"))).toBe(b)
  })

  test("a message counts for one, though the other had one before", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    const send = (leadId: LeadId, by: "outreach" | "inbox", day: number) =>
      moveLead(db, { leadId, to: "contacted", by, at: JUNE(day) })
    await send(one, "outreach", 2)
    await join(one, two)
    await send(one, "inbox", 5)
    await takeApart(two)
    expect((await rowOf(one)).contactedAt).toEqual(JUNE(2))
    expect(await rowOf(two)).toMatchObject({
      contactedAt: JUNE(5),
      contactedBy: "inbox",
    })
  })

  test("the site of the one that goes, chosen by the owner: another's shows", async () => {
    const [a, c, b] = [
      await find("A"),
      await find("C", site("c")),
      await find("B", site("b")),
    ]
    await join(a, c)
    await join(a, b)
    await update(a, { website: "https://c.example/shop" })
    await takeApart(c)
    expect(await rowOf(a)).toMatchObject(site("b"))
  })

  test("the same in a row, where no source had said the site of the first", async () => {
    const [a, b, c] = [
      await find("A"),
      await find("B"),
      await find("C", site("c")),
    ]
    await update(a, site("a"))
    await join(b, c)
    await join(a, b)
    await update(a, { website: "https://c.example/shop" })
    await takeApart(c)
    expect(await rowOf(a)).toMatchObject(site("a"))
  })

  test("one still in it had its site taken away: that shows nowhere", async () => {
    const [a, b, c] = [
      await find("A"),
      await find("B", site("b")),
      await find("C"),
    ]
    await update(b, { website: null })
    await join(a, b)
    await join(a, c)
    await takeApart(c)
    expect((await rowOf(a)).website).toBeNull()
    await takeApart(b)
    expect((await rowOf(a)).website).toBeNull()
    expect(await find("x", site("b"))).not.toBe(a)
  })

  test("one still in it had its site put right: that one shows", async () => {
    const [a, c, b] = [
      await find("A"),
      await find("C", site("c")),
      await find("B", site("old")),
    ]
    await update(b, site("right"))
    await join(a, c)
    await join(a, b)
    await update(a, { website: "https://c.example/shop" })
    await takeApart(c)
    expect(await rowOf(a)).toMatchObject(site("right"))
    await takeApart(b)
    expect((await rowOf(a)).website).toBeNull()
    expect(await rowOf(b)).toMatchObject(site("right"))
  })

  test("one still in it has a site too: its own comes first", async () => {
    const [a, c, b] = [
      await find("A", site("a")),
      await find("C", site("c")),
      await find("B", site("b")),
    ]
    await join(a, c)
    await join(a, b)
    await update(a, { website: "https://c.example/shop" })
    await takeApart(c)
    expect(await rowOf(a)).toMatchObject(site("a"))
  })

  test("one still in it has another in it: its own site shows", async () => {
    const [a, c, d, e] = [
      await find("A"),
      await find("C", site("c")),
      await find("D", site("d")),
      await find("E", site("e")),
    ]
    await join(a, c)
    await join(d, e)
    await join(a, d)
    await update(a, { website: "https://c.example/shop" })
    await takeApart(c)
    expect(await rowOf(a)).toMatchObject(site("d"))
  })

  test("known by a profile too, and its site changed meanwhile: it asks", async () => {
    const one = await find("One")
    const two = await find("Two", { profile })
    await update(two, site("two"))
    await join(one, two)
    await update(one, site("new"))
    await takeApart(two)
    expect(await rowOf(two)).toMatchObject(site("two"))
    const other = await find("x", site("two"))
    expect(other).not.toBe(two)
    expect((await get(two)).questions).toHaveLength(1)
  })

  test("a message to both is remembered, whoever goes first", async () => {
    const [a, b, c] = [await find("A"), await find("B"), await find("C")]
    const send = (leadId: LeadId, by: "outreach" | "inbox", day: number) =>
      moveLead(db, { leadId, to: "contacted", by, at: JUNE(day) })
    await send(b, "outreach", 1)
    await send(c, "outreach", 3)
    await join(a, b)
    await send(a, "inbox", 8)
    await join(a, c)
    await takeApart(b)
    await takeApart(c)
    expect(await rowOf(a)).toMatchObject({
      contactedAt: JUNE(8),
      contactedBy: "inbox",
    })
  })

  test("the question of the first and the last doesn't come back", async () => {
    const [a, b, c] = [
      await find("A", { ...site("a"), profile }),
      await find("B", { ...site("b"), profile }),
      await find("C", { ...site("c"), profile }),
    ]
    await join(b, c)
    await join(a, b)
    await takeApart(b)
    await takeApart(c)
    for (const id of [a, b, c]) expect((await get(id)).questions).toEqual([])
  })

  test("a no to one that is in another by now counts for the first", async () => {
    const other = await find("Other", { ...site("o"), profile })
    const [a, b, c] = [
      await find("A", site("a")),
      await find("B", site("b")),
      await find("C", { ...site("c"), profile }),
    ]
    await call(same.refuse, { leadId: other, otherId: c }, on())
    await join(b, c)
    await join(a, b)
    expect((await get(a)).questions).toEqual([])
    expect((await get(other)).questions).toEqual([])
  })

  test("said while they were joined, it counts for each of them", async () => {
    const [a, b, c, other, further] = [
      await find("A", site("a")),
      await find("B", { ...site("b"), profile }),
      await find("C", { ...site("c"), profile }),
      await find("Other", { ...site("other"), profile }),
      await find("Further", { ...site("further"), profile }),
    ]
    await join(b, c)
    await join(a, b)
    await join(other, further)
    await call(same.refuse, { leadId: a, otherId: other }, on())
    expect((await get(a)).questions).toEqual([])
    await takeApart(b)
    await takeApart(c)
    await takeApart(further)
    for (const id of [b, c, other, further])
      expect((await get(id)).questions).toEqual([])
  })

  test("two that the owner had called two, joined and apart again", async () => {
    const one = await find("One", { ...site("one"), profile })
    const two = await find("Two", { ...site("two"), profile })
    await call(same.refuse, { leadId: one, otherId: two }, on())
    await join(one, two)
    await takeApart(two)
    const [pair] = await db.select().from(leadNotSame)
    expect(new Set([pair?.leadId, pair?.otherId])).toEqual(new Set([one, two]))
    expect((await get(two)).questions).toEqual([])
  })
})
