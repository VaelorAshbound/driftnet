import { randomUUID } from "node:crypto"
import { drizzle } from "drizzle-orm/node-postgres"
import { eq, inArray, like } from "drizzle-orm"
import pg from "pg"
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test"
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
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
  idleTimeoutMillis: 0,
})
const db = drizzle({ client: pool })
// Of this run alone: others may test at the same time.
const run = `t${randomUUID().slice(0, 8)}`
const sources: Source[] = Array.from({ length: RIVALS }, (_, i) => ({
  id: `radar.${run}-${i}`,
  name: `Source ${i}`,
}))
const deps = { db, leads: { hashKey: () => "made up", sources } }

beforeAll(async () => {
  const all = Array.from({ length: RIVALS }, () => pool.connect())
  for (const client of await Promise.all(all)) client.release()
})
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
const atOnce = async (one: (i: number) => [Source | undefined, object]) => {
  const answers = await Promise.all(
    sources.map((_, i) => {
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

describe("twenty at the same moment", () => {
  test("one business from twenty sources: one lead, twenty sightings", async () => {
    const website = `https://${run}-bakery.example`
    const answers = await atOnce((i) => [sources[i], { website }])
    const leadId = only(answers)
    expect(answers.filter((answer) => answer.isNewLead)).toHaveLength(1)
    expect(answers.every((answer) => answer.isNewSighting)).toBe(true)
    expect(
      await db.$count(leadSightings, eq(leadSightings.leadId, leadId))
    ).toBe(RIVALS)
    // Its site and its name, each once.
    expect(await db.$count(leadKeys, eq(leadKeys.leadId, leadId))).toBe(2)
  })

  test("one item twenty times, which only has a name: one lead", async () => {
    const answers = await atOnce(() => [sources[0], { itemId: "nameless" }])
    const leadId = only(answers)
    expect(answers.filter((answer) => answer.isNewLead)).toHaveLength(1)
    expect(answers.filter((answer) => answer.isNewSighting)).toHaveLength(1)
    expect(
      await db.$count(leadSightings, eq(leadSightings.leadId, leadId))
    ).toBe(1)
  })

  test("one item, seen at twenty times: the latest stays", async () => {
    const at = (i: number) => new Date(Date.UTC(2026, 10, 1 + i))
    const answers = await atOnce((i) => [
      sources[0],
      { itemId: "often", title: `Look ${i}`, seenAt: at(i) },
    ])
    const leadId = only(answers)
    const [row] = await db
      .select()
      .from(leadSightings)
      .where(eq(leadSightings.leadId, leadId))
    expect(row).toMatchObject({
      title: `Look ${RIVALS - 1}`,
      lastSeenAt: at(RIVALS - 1),
    })
    const read = await readLead(db, leadId)
    expect(read.ok && read.lead.lastSeenAt).toEqual(at(RIVALS - 1))
  })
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
    await owner.query("update leads set status = 'dismissed' where id = $1", [
      first.leadId,
    ])
    const later = recordSightings(deps, source, [
      seen({ itemId: "d2", website }),
    ])
    // It stands in line behind the owner, not beside them.
    await expect
      .poll(async () => {
        const { rows } = await pool.query(
          "select 1 from pg_stat_activity where wait_event_type = 'Lock' and query ilike '%for update%' and query ilike '%lead%'"
        )
        return rows.length
      })
      .toBeGreaterThan(0)
    await owner.query("commit")
    expect(await later).toEqual([{ ok: false, reason: "DISMISSED" }])
  } finally {
    // Only does something when the wait above failed.
    await owner.query("rollback")
    owner.release()
  }
})
