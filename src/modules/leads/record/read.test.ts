import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { readLead, readSightings } from "#/modules/leads"
import { freshDatabase } from "../../../../test/support/database.ts"
import { leadKeys, leads, leadSightings } from "../schema.ts"

const JUNE = new Date("2026-06-01")
const leadId = newId<"Lead">()
const lead = {
  kind: "business",
  name: "Larkhaven",
  lastSeenAt: JUNE,
} as const

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
  await db.insert(leads).values({ ...lead, id: leadId, changedAt: JUNE })
})

const see = (itemId: string, createdAt: Date) =>
  db.insert(leadSightings).values({
    leadId,
    cameWithId: leadId,
    sourceId: "sources-places.map",
    itemId,
    kind: "business",
    name: "Larkhaven",
    facts: { type: "place" },
    firstSeenAt: JUNE,
    lastSeenAt: JUNE,
    createdAt,
  })

test("a lead, and one that isn't there", async () => {
  expect(await readLead(db, leadId)).toEqual({
    ok: true,
    lead: {
      ...lead,
      leadId,
      website: null,
      category: null,
      country: null,
      status: "new",
      contactedAt: null,
      createdAt: expect.any(Date),
      version: 1,
    },
    formerIds: [],
  })
  expect(await readLead(db, newId<"Lead">())).toEqual({
    ok: false,
    reason: "NOT_FOUND",
  })
})

test("sightings: newest first, in pages, each once", async () => {
  // Three of one millisecond: only their ids tell them apart.
  const days = [
    JUNE,
    JUNE,
    JUNE,
    new Date("2026-07-01"),
    new Date("2026-05-01"),
  ]
  for (const [i, day] of days.entries()) await see(`${i}`, day)
  const read: string[] = []
  let cursor: string | undefined
  for (;;) {
    const page = await readSightings(db, leadId, { cursor, limit: 2 })
    read.push(...page.items.map((item) => item.itemId))
    if (page.nextCursor === null) break
    cursor = page.nextCursor
  }
  expect(read).toEqual(["3", "2", "1", "0", "4"])
})

test("what belongs to a lead goes with it", async () => {
  await see("1", JUNE)
  await db.insert(leadKeys).values({
    leadId,
    cameWithId: leadId,
    type: "domain",
    value: "larkhaven.example",
    isIdentity: true,
  })
  await db.delete(leads).where(eq(leads.id, leadId))
  expect(await readSightings(db, leadId, {})).toEqual({
    items: [],
    nextCursor: null,
  })
  expect(await db.$count(leadKeys)).toBe(0)
})

test("the newest come straight from the index, without sorting", async () => {
  const { rows } = await db.transaction(async (tx) => {
    await tx.execute("set local enable_seqscan = off")
    await tx.execute("set local enable_bitmapscan = off")
    return tx.execute(
      `explain select * from lead_sightings where lead_id = '${leadId}'
        order by created_at desc, id desc limit 21`
    )
  })
  const plan = JSON.stringify(rows)
  expect(plan).toContain("Backward using lead_sightings_newest")
  expect(plan).not.toContain("Sort")
})
