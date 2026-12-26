import { eq, inArray, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import pg from "pg"
import { afterAll, afterEach, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  type LeadId,
  type LeadsDeps,
  readLeadChanges,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { leads } from "../../src/modules/leads/schema.ts"

// DN-68 acceptance, with two connections and Postgres' own clock. The rest is
// in src/modules/leads/record/changes.test.ts.
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: 3,
  idleTimeoutMillis: 0,
})
const db = drizzle({ client: pool })
const map: Source = { id: "sources-places.map", name: "The map" }

/** The limit is 30 seconds, and the line to Neon can be slow. */
const SLOW = 60_000
const made: LeadId[] = []
afterEach(async () => {
  await db.delete(leads).where(inArray(leads.id, made.splice(0)))
})
afterAll(() => pool.end())

/** Found long ago, whenever it is saved. */
async function find(on: LeadsDeps["db"]): Promise<LeadId> {
  const itemId = newId()
  const deps = { db: on, leads: { hashKey: () => "made up", sources: [map] } }
  const [answer] = await recordSightings(deps, map, [
    SightingInput.parse({
      itemId,
      seenAt: new Date("2026-06-01"),
      kind: "business",
      name: `Larkhaven ${itemId}`,
      facts: { type: "place" },
    }),
  ])
  if (!answer?.ok) throw new Error("refused")
  made.push(answer.leadId)
  return answer.leadId
}

/** A later module: it keeps its cursor, and asks until nothing comes. */
function laterModule() {
  let cursor: string | null = null
  return async () => {
    const found: LeadId[] = []
    for (;;) {
      const next = await readLeadChanges(db, { cursor, limit: 100 })
      ;({ cursor } = next)
      if (next.leads.length === 0) return found
      found.push(...next.leads.map(({ leadId }) => leadId))
    }
  }
}
const aMinuteLater = () =>
  db
    .update(leads)
    .set({ changedAt: sql`${leads.changedAt} - interval '61 seconds'` })
    .where(inArray(leads.id, made))

test(
  "one whose transaction was slow is found, though others came first",
  async () => {
    const read = laterModule()
    await read()
    let slow: LeadId | undefined
    let quick: LeadId | undefined
    await db.transaction(async (tx) => {
      slow = await find(tx)
      quick = await find(db)
      // Neither is told yet: the slow one would be missed for ever.
      expect(await read()).not.toContain(quick)
    })
    await aMinuteLater()
    const found = await read()
    expect(found.filter((id) => made.includes(id))).toEqual([slow, quick])
    expect(await read()).toEqual([])
  },
  SLOW
)

test(
  "one that takes over 30 seconds is stopped, and nothing of it stays",
  async () => {
    const client = await pool.connect()
    // Not `once`: the pooler can send its own error after the database's, and
    // one that nobody hears fails the whole run.
    const ended = new Promise<Error>((done) => client.on("error", done))
    let leadId: LeadId | undefined
    const slow = drizzle({ client }).transaction(async (tx) => {
      leadId = await find(tx)
      expect(await ended).toMatchObject({ code: "25P04" })
    })
    await expect(slow).rejects.toThrow(/rollback|terminat|timeout|connection/i)
    // Again: in there, the rollback that can't be sent hides a wrong code.
    expect(await ended).toMatchObject({ code: "25P04" })
    client.release(true)
    expect(leadId).toBeDefined()
    expect(await db.$count(leads, eq(leads.id, leadId ?? newId()))).toBe(0)
  },
  SLOW
)
