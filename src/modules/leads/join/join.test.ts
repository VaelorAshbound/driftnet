import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  moveLead,
  readLead,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { callOf, ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import type { LeadId } from "../contract.ts"
import {
  leadEvents,
  leadJoins,
  leadKeys,
  leadNotes,
  leads,
  leadSightings,
} from "../schema.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
const access = { hashKey: () => "made up", sources: [map] }
const { lead: procedures, note, same } = leadsRouter(access)

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})
const context = () => ownersCall({ db })
const get = (leadId: LeadId) =>
  call(procedures.get, { leadId }, { context: context() })
const join = (leadId: LeadId, otherId: LeadId) =>
  call(same.join, { leadId, otherId }, { context: context() })
const names = async () => {
  const input = { view: "new" } as const
  const { items } = await call(procedures.list, input, { context: context() })
  return items.map(({ name }) => name)
}

const JUNE = (day: number) => new Date(Date.UTC(2026, 5, day))
async function find(name: string, more: object = {}): Promise<LeadId> {
  const [answer] = await recordSightings({ db, leads: access }, map, [
    SightingInput.parse({
      itemId: name,
      seenAt: JUNE(1),
      kind: "business",
      name,
      facts: { type: "place" },
      ...more,
    }),
  ])
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}
const site = (name: string) => ({ website: `https://${name}.example/` })
const set = (leadId: LeadId, row: Partial<typeof leads.$inferInsert>) =>
  db.update(leads).set(row).where(eq(leads.id, leadId))
const rowOf = async (leadId: LeadId) => {
  const [row] = await db.select().from(leads).where(eq(leads.id, leadId))
  if (!row) throw new Error("gone")
  return row
}

describe("same.join", () => {
  test("the older one stays, whichever is named first", async () => {
    const [older, newer] = [await find("Older"), await find("Newer")]
    const third = await find("Third")
    expect(await join(newer, older)).toEqual({ leadId: older, version: 2 })
    expect(await join(older, third)).toEqual({ leadId: older, version: 3 })
    expect(await names()).toEqual(["Older"])
  })

  test("at one moment: the smaller id", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    await db.update(leads).set({ createdAt: JUNE(1) })
    const [smaller] = [one, two].toSorted()
    expect(await join(one, two)).toMatchObject({ leadId: smaller })
  })

  test("it gets what the other has, and all that belongs to it", async () => {
    const one = await find("One", { category: "bakery" })
    const other = {
      ...site("two"),
      category: "cafe",
      country: "DE",
      seenAt: JUNE(9),
    }
    const two = await find("Two", other)
    await moveLead(db, {
      leadId: two,
      to: "contacted",
      by: "outreach",
      at: JUNE(3),
    })
    const written = {
      leadId: two,
      noteId: newId<"Note">(),
      text: "Call on Monday",
      expectedVersion: 0,
    }
    await call(note.save, written, { context: context() })
    const before = [await rowOf(one), await rowOf(two)]
    await join(one, two)
    expect(await rowOf(one)).toEqual({
      ...before[0],
      status: "contacted",
      contactedAt: JUNE(3),
      contactedBy: "outreach",
      ...site("two"),
      country: "DE",
      lastSeenAt: JUNE(9),
      version: 3,
      changedAt: expect.any(Date),
    })
    // The other's row stays as it was, for taking them apart.
    expect(await rowOf(two)).toEqual({ ...before[1], mergedIntoId: one })
    for (const table of [leadKeys, leadSightings, leadNotes, leadEvents]) {
      const rows = await db
        .select({ leadId: table.leadId, cameWithId: table.cameWithId })
        .from(table)
      expect(new Set(rows.map(({ leadId }) => leadId))).toEqual(new Set([one]))
      expect(rows.map(({ cameWithId }) => cameWithId)).toContain(two)
    }
    const page = await get(one)
    expect(page.sightings.items.map(({ name }) => name)).toEqual(["Two", "One"])
    expect(page.notes.map(({ text }) => text)).toEqual(["Call on Monday"])
    expect(page.joined).toEqual([
      { leadId: two, name: "Two", joinedAt: expect.any(Date) },
    ])
  })

  test("the last one seen stays the last", async () => {
    const one = await find("One", { seenAt: JUNE(9) })
    await join(one, await find("Two"))
    expect((await rowOf(one)).lastSeenAt).toEqual(JUNE(9))
  })

  test("no other lead changes with it", async () => {
    const other = await find("Other", site("other"))
    const [one, two] = [await find("One"), await find("Two")]
    const before = [await rowOf(other), await get(other)]
    await join(one, two)
    expect([await rowOf(other), await get(other)]).toEqual(before)
  })

  test("already one: the same answer, and nothing changes", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    const answer = await join(one, two)
    const before = await rowOf(one)
    for (const [a, b] of [
      [one, two],
      [two, one],
      [one, one],
      [two, two],
    ] as const)
      expect(await join(a, b)).toEqual(answer)
    expect(await rowOf(one)).toEqual(before)
    expect(await db.$count(leadJoins)).toBe(1)
  })

  test("one that is gone", async () => {
    const one = await find("One")
    const gone = newId<"Lead">()
    for (const [a, b] of [
      [one, gone],
      [gone, one],
      [gone, gone],
    ] as const)
      await expect(join(a, b)).rejects.toMatchObject({ code: "NOT_FOUND" })
  })

  test("three in a row: every old id leads to the one that stayed", async () => {
    const [one, two, three] = [
      await find("One"),
      await find("Two"),
      await find("Three"),
    ]
    await join(three, two)
    await join(three, one)
    for (const id of [one, two, three]) {
      const read = await readLead(db, id)
      if (!read.ok) throw new Error(read.reason)
      expect(read.lead.leadId).toBe(one)
      expect(read.formerIds.toSorted()).toEqual([two, three].toSorted())
    }
    expect((await get(three)).joined.map(({ name }) => name)).toEqual([
      "Two",
      "Three",
    ])
  })

  test("nobody but the owner", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    await expect(
      call(
        same.join,
        { leadId: one, otherId: two },
        { context: callOf({ db }) }
      )
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" })
  })

  test("logged once, with ids only", async () => {
    const [one, two] = [await find("Marked one"), await find("Marked two")]
    const logs = captureLogs()
    await join(one, two)
    await join(one, two)
    expect(
      logs.lines.filter(({ event }) => event === "leads.lead.joined")
    ).toHaveLength(1)
    logs.expectLogged("leads.lead.joined", {
      level: "info",
      leadId: one,
      joinedId: two,
    })
    expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
  })

  test("it goes with the lead that stayed", async () => {
    const [one, two] = [await find("One"), await find("Two", site("two"))]
    await join(one, two)
    await db.delete(leads).where(eq(leads.id, one))
    for (const table of [leads, leadJoins, leadKeys, leadSightings])
      expect(await db.$count(table)).toBe(0)
  })
})

describe("after it", () => {
  test("a page of either from before the join is out of date", async () => {
    const [one, three] = [await find("One"), await find("Three")]
    await set(one, { version: 7 })
    await set(three, { version: 9 })
    expect(await join(one, three)).toEqual({ leadId: one, version: 10 })
    for (const [leadId, expectedVersion] of [
      [one, 7],
      [three, 9],
    ] as const)
      await expect(
        call(
          procedures.setStatus,
          { leadId, status: "saved", expectedVersion },
          { context: context() }
        )
      ).rejects.toMatchObject({ code: "CONFLICT" })
  })

  test("a no of the joined one counts, and it asks nothing by itself", async () => {
    const profile = { network: "bluesky", account: "shared" }
    const four = await find("Four", { ...site("four"), profile })
    const five = await find("Five", { ...site("five"), profile })
    const six = await find("Six", { ...site("six"), profile })
    await call(
      same.refuse,
      { leadId: five, otherId: six },
      { context: context() }
    )
    await join(four, five)
    const { questions } = await get(four)
    expect(questions).toEqual([])
    const other = (await get(six)).questions
    expect(other).toEqual([])
    const seven = await find("Seven", { ...site("seven"), profile })
    expect(
      (await get(seven)).questions.map((question) => question.other.leadId)
    ).toEqual([six, four])
  })
})
