import { randomUUID } from "node:crypto"
import { call } from "@orpc/server"
import { eq, inArray, like } from "drizzle-orm"
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres"
import pg from "pg"
import { afterAll, beforeAll, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  type LeadId,
  leadsRouter,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { hashWith } from "../../src/modules/leads/forget/hash.ts"
import { forgetOld } from "../../src/modules/leads/forget/job.ts"
import { itemMark } from "../../src/modules/leads/forget/tombstones.ts"
import { joinLeads } from "../../src/modules/leads/join/join.ts"
import { takeApart } from "../../src/modules/leads/join/take-apart.ts"
import {
  leadNotes,
  leads,
  leadSightings,
  leadTombstones,
} from "../../src/modules/leads/schema.ts"
import { ownersCall } from "../support/context.ts"
import { whileUncommitted } from "../support/held.ts"

// DN-80 acceptance: the forgetting, where the races are real, as the app role.
// The rest is in src/modules/leads/forget/.
const RIVALS = 6
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
  idleTimeoutMillis: 0,
})
const db: NodePgDatabase = drizzle({ client: pool })
const SLOW = 120_000
// Others use this database too: only what these tests make was last seen so
// long ago, and for the job it is the summer after.
const SEEN = new Date("2000-01-01")
const NOW = new Date("2000-07-01")
const run = `t${randomUUID().slice(0, 8)}`
const hashKey = () => run
const source: Source = { id: `radar.${run}`, name: "Made up" }
const access = { hashKey, sources: [source] }
const { lead: procedures, note } = leadsRouter(access)
const hashes: string[] = []

beforeAll(async () => {
  const all = Array.from({ length: RIVALS }, () => pool.connect())
  for (const client of await Promise.all(all)) client.release()
})
afterAll(async () => {
  await db.delete(leads).where(like(leads.name, `${run}%`))
  await db.delete(leadTombstones).where(inArray(leadTombstones.hash, hashes))
  await pool.end()
})

const websiteOf = (name: string) => `${run}-${name}.example`
async function record(name: string, more: object = {}, on = db) {
  const hashOf = hashWith(hashKey)
  hashes.push(
    hashOf({ type: "domain", value: websiteOf(name) }),
    hashOf(itemMark(source.id, name))
  )
  const [answer] = await recordSightings({ db: on, leads: access }, source, [
    SightingInput.parse({
      itemId: name,
      seenAt: SEEN,
      kind: "business",
      name: `${run} ${name}`,
      website: websiteOf(name),
      facts: { type: "place" },
      ...more,
    }),
  ])
  return answer
}
async function find(name: string): Promise<LeadId> {
  const answer = await record(name)
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}
const forget = (on = db) =>
  forgetOld({ db: on, hashKey, signal: new AbortController().signal }, NOW)
const on = (its = db) => ({ context: ownersCall({ db: its }) })
const save = (leadId: LeadId, its = db) =>
  call(
    procedures.setStatus,
    { leadId, status: "saved", expectedVersion: 1 },
    on(its)
  )
const write = (leadId: LeadId, its = db) =>
  call(
    note.save,
    { leadId, noteId: newId<"Note">(), text: "Call them", expectedVersion: 0 },
    on(its)
  )
const isThere = async (leadId: LeadId) =>
  (await db.$count(leads, eq(leads.id, leadId))) === 1

test(
  "saved, noted or seen just before: the lead stays, whole",
  async () => {
    const firsts: [
      string,
      (leadId: LeadId, its: NodePgDatabase) => Promise<unknown>,
    ][] = [
      ["saved", save],
      ["noted", write],
      ["seen", (_, its) => record("seen", { seenAt: NOW }, its)],
    ]
    for (const [name, first] of firsts) {
      const leadId = await find(name)
      await whileUncommitted(
        pool,
        (its) => first(leadId, its),
        () => forget(),
        {
          db,
          // It asks a few things before it has to wait.
          within: 20_000,
        }
      )
      expect(await isThere(leadId)).toBe(true)
      expect(
        await db.$count(leadSightings, eq(leadSightings.leadId, leadId))
      ).toBe(1)
      expect(await db.$count(leadNotes, eq(leadNotes.leadId, leadId))).toBe(
        name === "noted" ? 1 : 0
      )
      // The next one has only its own to wait for.
      await db
        .update(leads)
        .set({ lastSeenAt: NOW })
        .where(eq(leads.id, leadId))
    }
  },
  SLOW
)

test(
  "whoever comes while it goes hears that it is gone",
  async () => {
    const leadId = await find("gone")
    const dismissed = await find("dismissed")
    await db
      .update(leads)
      .set({ status: "dismissed" })
      .where(eq(leads.id, dismissed))
    const [gone, answers] = await whileUncommitted(
      pool,
      forget,
      () =>
        Promise.all([
          save(leadId).catch((error: unknown) => error),
          write(leadId).catch((error: unknown) => error),
          record("gone", { seenAt: NOW }),
          record("dismissed", { seenAt: NOW }),
        ]),
      { db, waiting: 4 }
    )
    expect(gone).toEqual({ new: 1, dismissed: 1 })
    const [isSaved, isNoted, again, never] = answers
    expect(isSaved).toMatchObject({ code: "NOT_FOUND" })
    expect(isNoted).toMatchObject({ code: "NOT_FOUND" })
    // Found again, a new one is new. A dismissed one stays away.
    expect(again).toMatchObject({ ok: true, isNewLead: true })
    expect(never).toEqual({ ok: false, reason: "DISMISSED" })
    expect(await isThere(leadId)).toBe(false)
    expect(await isThere(dismissed)).toBe(false)
  },
  SLOW
)

test(
  "joined or taken apart just before: both stay",
  async () => {
    const options = { db, within: 20_000 }
    const old = await find("old")
    const seen = await record("seen-now", { seenAt: NOW })
    if (!seen?.ok) throw new Error("refused")
    await whileUncommitted(
      pool,
      (its) => joinLeads(its, { leadId: old, otherId: seen.leadId }),
      () => forget(),
      options
    )
    expect(await isThere(old)).toBe(true)
    expect(await isThere(seen.leadId)).toBe(true)

    const [stays, joined] = [await find("stays"), await find("joined")]
    await joinLeads(db, { leadId: stays, otherId: joined })
    await whileUncommitted(
      pool,
      (its) => takeApart(its, joined),
      () => forget(),
      options
    )
    expect(await isThere(stays)).toBe(true)
    expect(await isThere(joined)).toBe(true)
  },
  SLOW
)

test(
  "found by something new and dismissed just before: one more night",
  async () => {
    const leadId = await find("late")
    const website = websiteOf("late")
    const stones = () =>
      db.$count(leadTombstones, inArray(leadTombstones.hash, hashes.slice(-4)))
    const [found, gone] = await whileUncommitted(
      pool,
      (its) =>
        its.transaction(async (tx) => {
          const inside = tx as unknown as NodePgDatabase
          const answer = await record("late-again", { website }, inside)
          await tx
            .update(leads)
            .set({ status: "dismissed" })
            .where(eq(leads.id, leadId))
          return answer
        }),
      () => forget(),
      { db, within: 20_000 }
    )
    expect(found).toMatchObject({ ok: true, leadId })
    // Its new item wasn't locked, so it could not be remembered.
    expect(gone).toEqual({ new: 0, dismissed: 0 })
    expect(await isThere(leadId)).toBe(true)
    expect(await stones()).toBe(0)
    expect(await forget()).toEqual({ new: 0, dismissed: 1 })
    expect(await stones()).toBe(3)
  },
  SLOW
)

test("5,000 at once go within the job's time", async () => {
  const many = 5_000
  const { rows } = await pool.query<{ id: LeadId }>(
    `with made as (
         insert into leads (id, kind, name, status, last_seen_at, changed_at)
         select gen_random_uuid(), 'business', $1 || ' ' || n,
           case when n % 2 = 0 then 'new' else 'dismissed' end, $2, $2
         from generate_series(1, $3) as n
         returning id
       ), seen as (
         insert into lead_sightings (id, lead_id, came_with_id, source_id,
           item_id, kind, name, facts, first_seen_at, last_seen_at)
         select gen_random_uuid(), id, id, $4, id, 'business', $1,
           '{"type":"place"}', $2, $2
         from made
       )
       select id from made`,
    [run, SEEN, many, source.id]
  )
  const hashOf = hashWith(hashKey)
  for (const { id } of rows) hashes.push(hashOf(itemMark(source.id, id)))
  const start = performance.now()
  expect(await forget()).toEqual({ new: many / 2, dismissed: many / 2 })
  // timeoutSeconds in forget/job.ts
  expect(performance.now() - start).toBeLessThan(300_000)
}, 330_000)
