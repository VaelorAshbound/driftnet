import { randomUUID } from "node:crypto"
import { drizzle } from "drizzle-orm/node-postgres"
import { and, eq, inArray, like } from "drizzle-orm"
import pg from "pg"
import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  type LeadId,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { updateLead } from "../../src/modules/leads/record/update.ts"
import { leadKeys, leads } from "../../src/modules/leads/schema.ts"

// DN-75: two that want one website at the same moment, as the app role. The
// rest is in src/modules/leads/record/.
const RIVALS = 4
const ROUNDS = 3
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

let ids: LeadId[]
beforeEach(async () => {
  ids = Array.from({ length: RIVALS }, () => newId<"Lead">())
  await db.insert(leads).values(
    ids.map((id) => ({
      id,
      kind: "business" as const,
      name: `${run} lead`,
      lastSeenAt: NOW,
      changedAt: NOW,
    }))
  )
})
const giveSite = (leadId: LeadId, website: string) =>
  updateLead(
    { db, hashKey: () => "made up" },
    { leadId, patch: { website }, expectedVersion: 1 }
  )
const whoHas = (site: string) =>
  db
    .select({ leadId: leadKeys.leadId })
    .from(leadKeys)
    .where(and(eq(leadKeys.value, site), leadKeys.isIdentity))

test(
  "four leads get one website: one has it, the others hear which",
  async () => {
    const site = `${run}-four.example`
    const answers = await Promise.all(ids.map((id) => giveSite(id, site)))
    const [owner, ...others] = await whoHas(site)
    if (!owner) throw new Error("nobody has it")
    expect(others).toEqual([])
    expect(answers).toEqual(
      ids.map((id) => ({
        ok: true,
        updated:
          id === owner.leadId
            ? { result: "saved", version: 2 }
            : { result: "website-taken", leadId: owner.leadId },
      }))
    )
    const saved = await db
      .select({ id: leads.id })
      .from(leads)
      .where(and(inArray(leads.id, ids), eq(leads.version, 2)))
    expect(saved).toEqual([{ id: owner.leadId }])
  },
  SLOW
)

test(
  "a source finds the site while the owner gives it to a lead: one lead",
  async () => {
    for (const [round, id] of ids.slice(0, ROUNDS).entries()) {
      const site = `${run}-${round}.example`
      const [updated, [recorded]] = await Promise.all([
        giveSite(id, site),
        recordSightings({ db, leads: access }, source, [
          SightingInput.parse({
            itemId: `${round}`,
            seenAt: NOW,
            kind: "business",
            name: `${run} found`,
            website: site,
            facts: { type: "place" },
          }),
        ]),
      ])
      if (!recorded?.ok || !updated.ok) throw new Error("refused")
      expect(await whoHas(site)).toEqual([{ leadId: recorded.leadId }])
      expect(updated.updated).toEqual(
        recorded.leadId === id
          ? { result: "saved", version: 2 }
          : { result: "website-taken", leadId: recorded.leadId }
      )
    }
  },
  SLOW
)
