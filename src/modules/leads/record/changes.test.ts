import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq, sql } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import {
  type Lead,
  type LeadId,
  moveLead,
  readLeadChanges,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { freshDatabase } from "../../../../test/support/database.ts"
import { plansOf } from "../../../../test/support/explain.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leads } from "../schema.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
const access = { hashKey: () => "made up", sources: [map] }

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})

const JUNE = new Date("2026-06-01")
const JULY = new Date("2026-07-01")

async function find(itemId: string, more: object = {}): Promise<LeadId> {
  const [answer] = await recordSightings({ db, leads: access }, map, [
    SightingInput.parse({
      itemId,
      seenAt: JUNE,
      kind: "business",
      name: itemId,
      facts: { type: "place" },
      ...more,
    }),
  ])
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}
/** As if it was that long ago. */
const later = (time: string) =>
  db.execute(`update leads set changed_at = changed_at - interval '${time}'`)
const names = (found: { leads: Lead[] }) => found.leads.map(({ name }) => name)

/** A later module: it keeps the cursor, and asks again. */
function reader() {
  let cursor: string | null = null
  return async (limit?: number) => {
    const found = await readLeadChanges(db, { cursor, ...(limit && { limit }) })
    ;({ cursor } = found)
    return names(found)
  }
}

describe("readLeadChanges", () => {
  test("every lead once, the oldest change first, in parts", async () => {
    for (const name of ["a", "b", "c"]) {
      await find(name)
      await later("2 minutes")
    }
    const next = reader()
    expect(await next(2)).toEqual(["a", "b"])
    expect(await next(2)).toEqual(["c"])
    expect(await next(2)).toEqual([])
    await find("d")
    await later("2 minutes")
    expect(await next(2)).toEqual(expect.arrayContaining(["d"]))
  })

  test("many of one moment, each once", async () => {
    for (const name of ["a", "b", "c", "d", "e"]) await find(name)
    await db.update(leads).set({ changedAt: JUNE })
    const next = reader()
    const read = [await next(2), await next(2), await next(2)].flat()
    expect(read).toEqual(["a", "b", "c", "d", "e"])
  })

  test("not the last minute: a slower one could still come before it", async () => {
    await find("a")
    await later("55 seconds")
    const next = reader()
    expect(await next()).toEqual([])
    await later("10 seconds")
    expect(await next()).toEqual(["a"])
  })

  test("what it tells is the lead, and nothing of ours", async () => {
    const leadId = await find("a", { country: "CA" })
    await later("2 minutes")
    const { leads: found } = await readLeadChanges(db, { cursor: null })
    expect(found).toEqual([
      {
        leadId,
        kind: "business",
        name: "a",
        website: null,
        category: null,
        country: "CA",
        status: "new",
        contactedAt: null,
        lastSeenAt: JUNE,
        createdAt: expect.any(Date),
        version: 1,
      },
    ])
  })

  test("a cursor that isn't one", async () => {
    await expect(readLeadChanges(db, { cursor: "made up" })).rejects.toThrow(
      "This page doesn't exist."
    )
  })

  test("the index starts at the cursor, and nothing is sorted", async () => {
    await find("a")
    await later("2 minutes")
    const { cursor } = await readLeadChanges(db, { cursor: null })
    const [plan] = await plansOf(db, () => readLeadChanges(db, { cursor }))
    expect(plan).toMatch(
      /using leads_changed.*\n.*Index Cond.*ROW\(changed_at, id\)/
    )
    expect(plan).not.toContain("Sort")
  })

  test("logged: how many, and how far behind", async () => {
    await find("Marked name")
    await later("5 minutes")
    const logs = captureLogs()
    const next = reader()
    await next()
    const line = logs.expectLogged("leads.changes.read", {
      level: "info",
      leads: 1,
    })
    expect(line["behindSeconds"]).toBeGreaterThanOrEqual(299)
    expect(line["behindSeconds"]).toBeLessThan(330)
    await next()
    logs.expectLogged("leads.changes.read", { leads: 0, behindSeconds: 0 })
    expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
  })
})

describe("what brings a lead back", () => {
  const website = "https://larkhaven.example"

  /** What happens after everything was read. */
  async function comesBack(what: (leadId: LeadId) => Promise<unknown>) {
    const leadId = await find("a", { title: "Old", country: "CA" })
    await later("2 minutes")
    const next = reader()
    await next()
    await what(leadId)
    await later("90 seconds")
    return (await next()).length > 0
  }
  const again = (more: object) =>
    find("a", { title: "Old", country: "CA", seenAt: JULY, ...more })

  test.each<[string, (leadId: LeadId) => Promise<unknown>]>([
    ["other words", () => again({ title: "New" })],
    ["a word less", () => again({ title: undefined })],
    ["other facts", () => again({ facts: { type: "place", city: "Lark" } })],
    ["a website", () => again({ website })],
    [
      "a move",
      (leadId) =>
        moveLead(db, { leadId, to: "contacted", by: "outreach", at: JULY }),
    ],
  ])("%s", async (_, what) => {
    expect(await comesBack(what)).toBe(true)
  })

  test("a second sighting of it", async () => {
    await find("a", { website })
    await later("2 minutes")
    const next = reader()
    await next()
    await find("b", { website })
    await later("90 seconds")
    expect(await next()).toEqual(["a"])
  })

  test.each<[string, (leadId: LeadId) => Promise<unknown>]>([
    ["only seen again", () => again({})],
    [
      "an old look that comes late",
      () => again({ title: "New", seenAt: JUNE }),
    ],
    [
      "a move that changes nothing",
      async (leadId) => {
        await db
          .update(leads)
          .set({ status: "won", contactedAt: JUNE, contactedBy: "owner" })
          .where(eq(leads.id, leadId))
        await moveLead(db, { leadId, to: "won", by: "pipeline", at: JULY })
      },
    ],
  ])("not %s", async (_, what) => {
    expect(await comesBack(what)).toBe(false)
  })
})

test("a write that changes a lead has 30 seconds to be saved", async () => {
  await find("a")
  const limits = await db.transaction(async (tx) => {
    const limit = async () => {
      const { rows } = await tx.execute<{ limit: string }>(
        sql`select current_setting('transaction_timeout') as limit`
      )
      return rows[0]?.limit
    }
    const before = await limit()
    await recordSightings({ db: tx, leads: access }, map, [
      SightingInput.parse({
        itemId: "b",
        seenAt: JUNE,
        kind: "business",
        name: "b",
        facts: { type: "place" },
      }),
    ])
    return [before, await limit()]
  })
  expect(limits).toEqual(["0", "30s"])
})

test("a change has the time of its write, not of a slow transaction's start", async () => {
  const leadId = await find("a")
  await db.transaction(async (tx) => {
    await tx.execute("select pg_sleep(0.05)")
    await moveLead(tx, { leadId, to: "contacted", by: "outreach", at: JULY })
    const { rows } = await tx.execute(
      "select changed_at > now() + interval '40 ms' as is_later from leads"
    )
    expect(rows).toEqual([{ is_later: true }])
  })
})
