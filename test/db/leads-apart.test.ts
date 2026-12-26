import { randomUUID } from "node:crypto"
import { drizzle } from "drizzle-orm/node-postgres"
import { eq, inArray, like } from "drizzle-orm"
import pg from "pg"
import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test"
import {
  addLeadEvent,
  type LeadId,
  moveLead,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { joinLeads } from "../../src/modules/leads/join/join.ts"
import { takeApart } from "../../src/modules/leads/join/take-apart.ts"
import {
  leadEvents,
  leadJoins,
  leadKeys,
  leads,
  leadSightings,
} from "../../src/modules/leads/schema.ts"
import { whileUncommitted } from "../support/held.ts"

// DN-77 acceptance: taking apart, where the races are real, as the app role. The rest is in
// src/modules/leads/join/.
const RIVALS = 6
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
  idleTimeoutMillis: 0,
})
const db = drizzle({ client: pool })
const NOW = new Date("2026-12-01")
const SLOW = 60_000
// Of this run alone: others may test at the same time.
const run = `t${randomUUID().slice(0, 8)}`
const source: Source = { id: `radar.${run}`, name: "Made up" }
const access = { hashKey: () => "made up", sources: [source] }

beforeAll(async () => {
  const all = Array.from({ length: RIVALS }, () => pool.connect())
  for (const client of await Promise.all(all)) client.release()
})
afterAll(async () => {
  await db.delete(leads).where(like(leads.name, `${run}%`))
  await pool.end()
})

let items = 0
const sighting = (itemId: string, more: object = {}) =>
  SightingInput.parse({
    itemId,
    seenAt: NOW,
    kind: "business",
    name: `${run} ${itemId}`,
    facts: { type: "place" },
    ...more,
  })
async function record(itemId: string, more: object = {}): Promise<LeadId> {
  const [answer] = await recordSightings({ db, leads: access }, source, [
    sighting(itemId, more),
  ])
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}
let one: LeadId
let two: LeadId
let item: string
beforeEach(async () => {
  const nth = (items += 1)
  const mine = `${nth}`
  item = mine
  const first = await record(`${mine}-one`)
  const second = await record(`${mine}-two`, {
    website: `${run}-${mine}.example`,
  })
  // Too late, and it is the next test's turn already.
  if (nth === items) [one, two] = [first, second]
})
const join = (
  leadId: LeadId,
  otherId: LeadId,
  on: Parameters<typeof joinLeads>[0] = db
) => joinLeads(on, { leadId, otherId })
const inside = (leadId: LeadId) =>
  db.$count(leadSightings, eq(leadSightings.leadId, leadId))

/** Both leads and what belongs to them, but for what always moves on. */
const all = async () => {
  const both = inArray(leads.id, [one, two])
  const rows = await db.select().from(leads).where(both).orderBy(leads.id)
  const seen = await db
    .select()
    .from(leadSightings)
    .where(inArray(leadSightings.leadId, [one, two]))
    .orderBy(leadSightings.id)
  const keys = await db
    .select()
    .from(leadKeys)
    .where(inArray(leadKeys.leadId, [one, two]))
    .orderBy(leadKeys.id)
  return {
    leads: rows.map((row) => ({
      ...row,
      version: null,
      changedAt: null,
      takenApartAt: null,
    })),
    seen,
    keys,
  }
}

test(
  "joined and taken apart: both are as before, field by field",
  async () => {
    const before = await all()
    await join(one, two)
    expect(await all()).not.toEqual(before)
    expect(await takeApart(db, two)).toEqual({ ok: true, changed: true })
    expect(await all()).toEqual(before)
  },
  SLOW
)

test(
  "whoever waited meanwhile writes to the one it is about",
  async () => {
    await join(one, two)
    const website = `${run}-${item}.example`
    const event = {
      leadId: two,
      type: "inbox.reply",
      key: "1",
      at: NOW,
      title: "They replied",
    } as const
    const move = { leadId: two, to: "contacted", by: "outreach" } as const
    const [, answers] = await whileUncommitted(
      pool,
      (held) => takeApart(held, two),
      () =>
        Promise.all([
          record(`${item}-again`, { website }),
          moveLead(db, { ...move, at: NOW }),
          addLeadEvent(db, event),
          takeApart(db, two),
        ]),
      { db, waiting: 4 }
    )
    expect(answers).toEqual([
      two,
      { ok: true, changed: true, status: "contacted" },
      { ok: true, isNew: true },
      { ok: true, changed: false },
    ])
    expect([await inside(one), await inside(two)]).toEqual([1, 2])
    expect(await db.$count(leadEvents, eq(leadEvents.leadId, two))).toBe(2)
    expect(await db.$count(leadJoins, eq(leadJoins.leadId, two))).toBe(0)
    const [stayed] = await db.select().from(leads).where(eq(leads.id, one))
    expect(stayed).toMatchObject({ status: "new", contactedAt: null })
  },
  SLOW
)

test(
  "three in a row, found, joined and taken apart at once: nobody is blocked",
  async () => {
    const website = `${run}-${item}-three.example`
    const three = await record(`${item}-three`, { website })
    // The last one into the one in the middle, and that into the first.
    await join(two, three)
    await join(one, two)
    const again = (id: string, day: number) =>
      record(`${item}-${id}`, {
        country: "DE",
        seenAt: new Date(NOW.getTime() + day * 24 * 60 * 60 * 1000),
      })
    // Few enough that the last one isn't waiting for its 10 seconds.
    await Promise.all([
      again("three", 1),
      takeApart(db, two),
      join(one, two),
      record(`${item}-new`, { website }),
    ])
    // Whatever came first: each has its own, and what was found for it.
    await takeApart(db, three)
    await takeApart(db, two)
    expect([await inside(one), await inside(two), await inside(three)]).toEqual(
      [1, 1, 2]
    )
    const [last] = await db.select().from(leads).where(eq(leads.id, three))
    expect(last).toMatchObject({ country: "DE", mergedIntoId: null })
    expect(await db.$count(leadJoins, eq(leadJoins.intoId, one))).toBe(0)
  },
  2 * SLOW
)
