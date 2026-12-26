import { randomUUID } from "node:crypto"
import { drizzle } from "drizzle-orm/node-postgres"
import { eq, like } from "drizzle-orm"
import pg from "pg"
import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  addLeadEvent,
  type LeadId,
  moveLead,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { joinLeads } from "../../src/modules/leads/join/join.ts"
import { saveNote } from "../../src/modules/leads/notes/notes.ts"
import {
  leadEvents,
  leadJoins,
  leadNotes,
  leads,
  leadSightings,
} from "../../src/modules/leads/schema.ts"
import { whileUncommitted } from "../support/held.ts"

// DN-77 acceptance, where the races are real, as the app role. The rest is in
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

test(
  "both ways at once, from many: one lead, one answer",
  async () => {
    const answers = await Promise.all([
      join(one, two),
      join(two, one),
      join(one, two),
      join(two, one),
    ])
    expect(answers).toEqual(
      answers.map(() => ({ ok: true, leadId: one, version: 2 }))
    )
    expect(await db.$count(leadJoins, eq(leadJoins.intoId, one))).toBe(1)
    expect(await inside(one)).toBe(2)
  },
  SLOW
)

test(
  "three in a ring at once: one lead, nothing lost, nobody blocked",
  async () => {
    const three = await record(`${item}-three`)
    const answers = await Promise.all([
      join(one, two),
      join(two, three),
      join(three, one),
    ])
    expect(answers.every((answer) => answer.ok)).toBe(true)
    expect(await inside(one)).toBe(3)
    const rows = await db
      .select({ into: leads.mergedIntoId })
      .from(leads)
      .where(like(leads.name, `${run} ${item}-%`))
    expect(rows.filter(({ into }) => into === null)).toHaveLength(1)
    expect(rows.filter(({ into }) => into === one)).toHaveLength(2)
  },
  SLOW
)

test(
  "whoever waited for the one that was joined writes to the one that stayed",
  async () => {
    const website = `${run}-${item}.example`
    const event = {
      leadId: two,
      type: "inbox.reply",
      key: "1",
      at: NOW,
      title: "They replied",
    } as const
    const note = {
      leadId: two,
      noteId: newId<"Note">(),
      text: "Call",
      expectedVersion: 0,
    }
    const move = { leadId: two, to: "contacted", by: "outreach" } as const
    const [, answers] = await whileUncommitted(
      pool,
      (held) => join(one, two, held),
      () =>
        Promise.all([
          record(`${item}-again`, { website }),
          moveLead(db, { ...move, at: NOW }),
          addLeadEvent(db, event),
          saveNote(db, note),
        ]),
      { db, waiting: 4 }
    )
    expect(answers).toEqual([
      one,
      { ok: true, changed: true, status: "contacted" },
      { ok: true, isNew: true },
      { ok: true, version: 1 },
    ])
    expect(await inside(one)).toBe(3)
    expect(await db.$count(leadNotes, eq(leadNotes.leadId, one))).toBe(1)
    expect(await db.$count(leadEvents, eq(leadEvents.leadId, one))).toBe(2)
    const [stayed] = await db.select().from(leads).where(eq(leads.id, one))
    expect(stayed).toMatchObject({ status: "contacted", version: 3 })
    const [joined] = await db.select().from(leads).where(eq(leads.id, two))
    expect(joined).toMatchObject({ status: "new", mergedIntoId: one })
  },
  SLOW
)
