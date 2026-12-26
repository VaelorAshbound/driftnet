import { randomUUID } from "node:crypto"
import { call } from "@orpc/server"
import { drizzle } from "drizzle-orm/node-postgres"
import { eq, inArray, like } from "drizzle-orm"
import pg from "pg"
import { afterAll, describe, expect, test } from "vite-plus/test"
import { type Id, newId } from "#/lib/ids.ts"
import { leadsRouter } from "#/modules/leads"
import { idempotencyKeys } from "../../src/modules/foundation/schema.ts"
import {
  type LeadId,
  leads,
  leadSightings,
} from "../../src/modules/leads/schema.ts"
import { ownersCall } from "../support/context.ts"
import { taken } from "../support/leads.ts"

// DN-71 acceptance, where the races are real: many connections to one
// Postgres, as the app role. The rest is in src/modules/leads/record/.
const RIVALS = 8
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
})
const SLOW = 60_000
const db = drizzle({ client: pool })
// Of this run alone: others may test at the same time.
const run = `t${randomUUID().slice(0, 8)}`
const entries: Id<"Entry">[] = []
const newEntry = () => {
  const entryId = newId<"Entry">()
  entries.push(entryId)
  return entryId
}

afterAll(async () => {
  await db.delete(leads).where(like(leads.name, `${run}%`))
  await db.delete(idempotencyKeys).where(inArray(idempotencyKeys.key, entries))
  await pool.end()
})

const { add } = leadsRouter({ sources: [], hashKey: () => "made up" }).lead
const atOnce = (one: () => { entryId: Id<"Entry">; [field: string]: string }) =>
  Promise.all(
    Array.from({ length: RIVALS }, () =>
      taken(call(add, one(), { context: ownersCall({ db }) }))
    )
  )
const sightingsOf = (leadId: LeadId) =>
  db.$count(leadSightings, eq(leadSightings.leadId, leadId))

describe("many at the same moment", () => {
  test(
    "one entry, sent eight times: one lead, one answer",
    async () => {
      const entryId = newEntry()
      const answers = await atOnce(() => ({ entryId, name: `${run} one` }))
      const [first] = answers
      if (!first) throw new Error("no answer")
      expect(answers).toEqual(answers.map(() => first))
      expect(first.result).toBe("added")
      expect(await db.$count(leads, eq(leads.name, `${run} one`))).toBe(1)
      expect(await sightingsOf(first.leadId)).toBe(1)
    },
    SLOW
  )

  test(
    "eight entries of one website: one lead, added once and then known",
    async () => {
      const website = `${run}.example`
      const answers = await atOnce(() => ({
        entryId: newEntry(),
        website,
        name: `${run} site`,
      }))
      const [leadId, ...others] = new Set(answers.map((one) => one.leadId))
      expect(others).toEqual([])
      if (!leadId) throw new Error("no lead")
      expect(answers.map(({ result }) => result).toSorted()).toEqual([
        "added",
        ...Array.from({ length: RIVALS - 1 }, () => "known"),
      ])
      expect(await sightingsOf(leadId)).toBe(RIVALS)
    },
    SLOW
  )
})
