import { randomUUID } from "node:crypto"
import { drizzle } from "drizzle-orm/node-postgres"
import { eq, inArray, like } from "drizzle-orm"
import pg from "pg"
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test"
import {
  readLead,
  recordSightings,
  SightingInput,
  type LeadId,
  type Source,
} from "#/modules/leads"
import {
  leadKeys,
  leads,
  leadSightings,
} from "../../src/modules/leads/schema.ts"

// DN-66 acceptance, where the races are real: many connections to one
// Postgres, as the app role. The rest is in src/modules/leads/record/.
const RIVALS = 20
// Each waits for those before it: enough for a race, and three times faster.
const FEWER = 8
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
  idleTimeoutMillis: 0,
})
const SLOW = 60_000
const db = drizzle({ client: pool })
// The last of twenty waits for all before it. On a slow line that is longer
// than the app's ten seconds; here only who wins counts, not how fast. For its
// transaction alone: Neon's pooler gives a session to others afterwards.
const patient: typeof db = Object.assign(Object.create(db) as typeof db, {
  transaction: (work: Parameters<typeof db.transaction>[0]) =>
    db.transaction(async (tx) => {
      await tx.execute("set local statement_timeout = '50s'")
      return work(tx)
    }),
})
// Of this run alone: others may test at the same time.
const run = `t${randomUUID().slice(0, 8)}`
const sources: Source[] = Array.from({ length: RIVALS }, (_, i) => ({
  id: `radar.${run}-${i}`,
  name: `Source ${i}`,
}))
const deps = { db: patient, leads: { hashKey: () => "made up", sources } }

beforeAll(async () => {
  const connected = sources.map(() => pool.connect())
  for (const client of await Promise.all(connected)) client.release()
}, SLOW)
afterAll(async () => {
  const mine = db
    .select({ id: leadSightings.leadId })
    .from(leadSightings)
    .where(like(leadSightings.sourceId, `radar.${run}-%`))
  await db.delete(leads).where(inArray(leads.id, mine))
  await pool.end()
})

const seen = (more: object) =>
  SightingInput.parse({
    itemId: "1",
    seenAt: new Date("2026-12-01"),
    kind: "business",
    name: "Larkhaven Bakery",
    facts: { type: "place" },
    ...more,
  })

/** All at once, each on a connection of its own. */
const atOnce = async (
  rivals: number,
  one: (i: number) => [Source | undefined, object]
) => {
  const answers = await Promise.all(
    Array.from({ length: rivals }, (_, i) => {
      const [source, more] = one(i)
      if (!source) throw new Error("no such source")
      return recordSightings(deps, source, [seen(more)])
    })
  )
  return answers.flat().map((answer) => {
    if (!answer.ok) throw new Error(answer.reason)
    return answer
  })
}

const only = (answers: { leadId: LeadId }[]) => {
  const [leadId, ...others] = new Set(answers.map((answer) => answer.leadId))
  expect(others).toEqual([])
  if (!leadId) throw new Error("no lead")
  return leadId
}

describe("many at the same moment", () => {
  test(
    "one business from twenty sources: one lead, twenty sightings",
    async () => {
      const website = `https://${run}-bakery.example`
      const answers = await atOnce(RIVALS, (i) => [sources[i], { website }])
      const leadId = only(answers)
      expect(answers.filter((answer) => answer.isNewLead)).toHaveLength(1)
      expect(answers.every((answer) => answer.isNewSighting)).toBe(true)
      expect(
        await db.$count(leadSightings, eq(leadSightings.leadId, leadId))
      ).toBe(RIVALS)
      // Its site and its name, each once.
      expect(await db.$count(leadKeys, eq(leadKeys.leadId, leadId))).toBe(2)
    },
    SLOW
  )

  test(
    "one item from many calls, which only has a name: one lead",
    async () => {
      const answers = await atOnce(FEWER, () => [
        sources[0],
        { itemId: "nameless" },
      ])
      const leadId = only(answers)
      expect(answers.filter((answer) => answer.isNewLead)).toHaveLength(1)
      expect(answers.filter((answer) => answer.isNewSighting)).toHaveLength(1)
      expect(
        await db.$count(leadSightings, eq(leadSightings.leadId, leadId))
      ).toBe(1)
    },
    SLOW
  )

  test(
    "one item, seen at different times: the latest stays",
    async () => {
      const at = (i: number) => new Date(Date.UTC(2026, 10, 1 + i))
      const answers = await atOnce(FEWER, (i) => [
        sources[0],
        { itemId: "often", title: `Look ${i}`, seenAt: at(i) },
      ])
      const leadId = only(answers)
      const [row] = await db
        .select()
        .from(leadSightings)
        .where(eq(leadSightings.leadId, leadId))
      expect(row).toMatchObject({
        title: `Look ${FEWER - 1}`,
        lastSeenAt: at(FEWER - 1),
      })
      const read = await readLead(db, leadId)
      expect(read.ok && read.lead.lastSeenAt).toEqual(at(FEWER - 1))
    },
    SLOW
  )
})

test("a dismissal in the same moment: the sighting waits for it", async () => {
  const website = `https://${run}-dismissed.example`
  const [source] = sources
  if (!source) throw new Error("no source")
  const [first] = await recordSightings(deps, source, [
    seen({ itemId: "d1", website }),
  ])
  if (!first?.ok) throw new Error("refused")
  const owner = await pool.connect()
  try {
    await owner.query("begin")
    const { rows } = await owner.query(
      "update leads set status = 'dismissed' where id = $1 returning pg_backend_pid() as pid",
      [first.leadId]
    )
    const later = recordSightings(deps, source, [
      seen({ itemId: "d2", website }),
    ])
    // It stands in line behind the owner, not beside them.
    await vi.waitFor(
      async () => {
        const waiting = await pool.query(
          "select 1 from pg_stat_activity where $1 = any(pg_blocking_pids(pid))",
          [rows[0]?.pid]
        )
        expect(waiting.rows).toHaveLength(1)
      },
      { timeout: 8_000, interval: 100 }
    )
    await owner.query("commit")
    expect(await later).toEqual([{ ok: false, reason: "DISMISSED" }])
  } finally {
    // Only does something when the wait above failed.
    await owner.query("rollback")
    owner.release()
  }
})
