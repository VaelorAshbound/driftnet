import { randomUUID } from "node:crypto"
import { call } from "@orpc/server"
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres"
import { eq, inArray, like } from "drizzle-orm"
import pg from "pg"
import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  type LeadId,
  leadsRouter,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"

import { idempotencyKeys } from "../../src/modules/foundation/schema.ts"
import { eraseLead } from "../../src/modules/leads/forget/erase.ts"
import { hashWith } from "../../src/modules/leads/forget/hash.ts"
import { itemMark } from "../../src/modules/leads/forget/tombstones.ts"
import { updateLead } from "../../src/modules/leads/record/update.ts"
import { leads, leadTombstones } from "../../src/modules/leads/schema.ts"
import { ownersCall } from "../support/context.ts"
import { whileUncommitted } from "../support/held.ts"
import { taken } from "../support/leads.ts"

// DN-79 acceptance: deleting, where the races are real, as the app role. The
// rest is in src/modules/leads/forget/.
const RIVALS = 6
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
  idleTimeoutMillis: 0,
})
const db: NodePgDatabase = drizzle({ client: pool })
const SLOW = 60_000
// Of this run alone: others may test at the same time.
const run = `t${randomUUID().slice(0, 8)}`
const hashKey = () => run
const source: Source = { id: `radar.${run}`, name: "Made up" }
const access = { hashKey, sources: [source] }
const { add } = leadsRouter(access).lead
const entries: string[] = []
const hashes: string[] = []

beforeAll(async () => {
  const all = Array.from({ length: RIVALS }, () => pool.connect())
  for (const client of await Promise.all(all)) client.release()
})
afterAll(async () => {
  await db.delete(leads).where(like(leads.name, `${run}%`))
  await db.delete(leadTombstones).where(inArray(leadTombstones.hash, hashes))
  await db.delete(idempotencyKeys).where(inArray(idempotencyKeys.key, entries))
  await pool.end()
})

let items = 0
let website: string
let itemId: string
/** What this test's leads are called: a lead that another one left behind
 *  isn't counted here. */
let mine: string
let one: LeadId
beforeEach(async () => {
  const nth = (items += 1)
  itemId = `${items}`
  mine = `${run} ${items}:`
  website = `${run}-${items}.example`
  const hashOf = hashWith(hashKey)
  hashes.push(
    hashOf({ type: "domain", value: website }),
    hashOf(itemMark(source.id, itemId)),
    hashOf(itemMark(source.id, `${itemId}-again`))
  )
  const first = await record(itemId)
  if (!first?.ok) throw new Error("refused")
  // Too late, and it is the next test's turn already.
  if (nth === items) one = first.leadId
})
async function record(item: string, on = db, path = "") {
  const [answer] = await recordSightings({ db: on, leads: access }, source, [
    SightingInput.parse({
      itemId: item,
      seenAt: new Date("2026-12-01"),
      kind: "business",
      name: `${mine} ${item}`,
      website: website + path,
      facts: { type: "place" },
    }),
  ])
  return answer
}
const erase = (on = db, isByRequest = false) =>
  eraseLead({ db: on, hashKey }, { leadId: one, isByRequest })
const addByHand = (on = db) => {
  const entryId = newId<"Entry">()
  entries.push(entryId)
  return call(
    add,
    { entryId, website, name: `${mine} by hand` },
    { context: ownersCall({ db: on }) }
  )
}
const leadsLeft = () => db.$count(leads, like(leads.name, `${mine}%`))

test(
  "a source that comes while it is deleted is refused",
  async () => {
    const [erased, answers] = await whileUncommitted(
      pool,
      erase,
      () => Promise.all([record(itemId), record(`${itemId}-again`)]),
      { db, waiting: 2 }
    )
    expect(erased).toEqual({ erased: true })
    const dismissed = { ok: false, reason: "DISMISSED" }
    expect(answers).toEqual([dismissed, dismissed])
    expect(await leadsLeft()).toBe(0)
  },
  SLOW
)

test(
  "somebody who asked is refused under another spelling, too",
  async () => {
    const [, answer] = await whileUncommitted(
      pool,
      (held) => erase(held, true),
      () => record(`${itemId}-again`, db, "/@one"),
      { db }
    )
    expect(answer).toEqual({ ok: false, reason: "DELETED_ON_REQUEST" })
    expect(await leadsLeft()).toBe(0)
  },
  SLOW
)

test(
  "what a source brings just before is deleted too, and remembered",
  async () => {
    let locked: number | undefined
    const watched: NodePgDatabase = Object.assign(
      Object.create(db) as NodePgDatabase,
      {
        transaction: (work: Parameters<NodePgDatabase["transaction"]>[0]) =>
          db.transaction(async (tx) => {
            const answer = await work(tx)
            const { rows } = await tx.execute<{ many: number }>(
              "select count(*)::int as many from pg_locks where pid = pg_backend_pid() and locktype = 'advisory' and mode = 'ExclusiveLock'"
            )
            locked = rows[0]?.many
            return answer
          }),
      }
    )
    const [found, erased] = await whileUncommitted(
      pool,
      (held) => record(`${itemId}-again`, held),
      () => erase(watched),
      { db }
    )
    // Its website and both items: nobody can bring it back by the new one.
    expect(locked).toBe(3)
    expect(found).toMatchObject({ ok: true, leadId: one, isNewLead: false })
    expect(erased).toEqual({ erased: true })
    expect(await leadsLeft()).toBe(0)
    // Its second item too, without the website.
    website = `${run}-${itemId}-other.example`
    expect(await record(`${itemId}-again`)).toMatchObject({ ok: false })
  },
  SLOW
)

test(
  "the owner who adds it at that moment gets a new one",
  async () => {
    const [, added] = await whileUncommitted(
      pool,
      erase,
      () => taken(addByHand()),
      { db }
    )
    expect(added.result).toBe("added")
    expect(added.leadId).not.toBe(one)
    // And its source may come again.
    expect(await record(`${itemId}-again`)).toMatchObject({
      ok: true,
      leadId: added.leadId,
    })
    await db.delete(leads).where(eq(leads.id, added.leadId))
  },
  SLOW
)

test(
  "but not when they asked for it",
  async () => {
    const [, added] = await whileUncommitted(
      pool,
      (held) => erase(held, true),
      () => addByHand(),
      { db }
    )
    expect(added).toEqual({ result: "deleted-on-request" })
    expect(await leadsLeft()).toBe(0)
  },
  SLOW
)

test(
  "another lead that gets their website at that moment is refused",
  async () => {
    const other = newId<"Lead">()
    const now = new Date("2026-12-01")
    await db.insert(leads).values({
      id: other,
      kind: "business",
      name: `${mine} other`,
      lastSeenAt: now,
      changedAt: now,
    })
    const [, updated] = await whileUncommitted(
      pool,
      (held) => erase(held, true),
      () =>
        updateLead(
          { db, hashKey },
          { leadId: other, patch: { website }, expectedVersion: 1 }
        ),
      { db }
    )
    expect(updated).toEqual({
      ok: true,
      updated: { result: "deleted-on-request" },
    })
    await db.delete(leads).where(eq(leads.id, other))
  },
  SLOW
)

test(
  "deleted six times at once: once",
  async () => {
    const answers = await Promise.all(
      Array.from({ length: RIVALS }, () => erase())
    )
    expect(answers.filter(({ erased }) => erased)).toHaveLength(1)
  },
  SLOW
)

test("the app may add and remove a tombstone, not change one", async () => {
  await erase()
  await expect(
    pool.query("update lead_tombstones set reason = 'deleted' where false")
  ).rejects.toThrow("permission denied for table lead_tombstones")
})
