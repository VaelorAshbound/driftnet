import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq, ne } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { type LeadStatus, moveLead } from "#/modules/leads"
import { callOf, ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import { leadEvents, leads } from "../schema.ts"

const NOV = new Date("2026-11-01")
const DEC = new Date("2026-12-01")
const leadId = newId<"Lead">()
const { setStatus } = leadsRouter({
  sources: [],
  hashKey: () => undefined,
}).lead

let db: PgliteDatabase
const others = async () =>
  JSON.stringify(await db.select().from(leads).where(ne(leads.id, leadId)))
let othersBefore: string
beforeEach(async () => {
  db = await freshDatabase()
  await db.insert(leads).values({
    kind: "person",
    name: "Somebody else",
    status: "saved",
    lastSeenAt: NOV,
    changedAt: NOV,
  })
  othersBefore = await others()
})
afterEach(async () => {
  if ((await others()) !== othersBefore) throw new Error("another lead changed")
})

const given = (status: LeadStatus, more: object = {}) =>
  db.insert(leads).values({
    id: leadId,
    kind: "business",
    name: "Marked name",
    lastSeenAt: NOV,
    changedAt: NOV,
    status,
    ...more,
  })
const set = (status: LeadStatus, expectedVersion: number) =>
  call(
    setStatus,
    { leadId, status, expectedVersion },
    { context: ownersCall({ db }) }
  )
const leadNow = async () => {
  const [row] = await db.select().from(leads).where(eq(leads.id, leadId))
  return row
}

describe("lead.setStatus", () => {
  test("Save: the status, the version, the time, and a line", async () => {
    await given("new")
    expect(await set("saved", 1)).toEqual({ version: 2 })
    const lead = await leadNow()
    expect(lead).toMatchObject({ status: "saved", version: 2 })
    expect(lead?.changedAt).not.toEqual(NOV)
    expect(await db.select().from(leadEvents)).toMatchObject([
      { leadId, type: "leads.moved", key: "2", title: "Saved" },
    ])
  })

  test("Dismiss, and Undo: as it was", async () => {
    await given("saved")
    const { version } = await set("dismissed", 1)
    expect(await set("saved", version)).toEqual({ version: 3 })
    expect((await leadNow())?.status).toBe("saved")
  })

  test("the owner may go anywhere, and each has its words", async () => {
    await given("won")
    const way = [
      ["new", "New"],
      ["lost", "Lost"],
      ["talking", "Talking"],
      ["contacted", "Contacted"],
      ["won", "Won"],
      ["dismissed", "Dismissed"],
      ["saved", "Saved"],
    ] as const
    let version = 1
    for (const [status] of way) ({ version } = await set(status, version))
    const lines = await db.select().from(leadEvents).orderBy(leadEvents.id)
    expect(lines.map(({ title }) => title)).toEqual(
      way.map(([, title]) => title)
    )
  })

  test("what it is already: nothing changes", async () => {
    await given("saved")
    const before = await leadNow()
    expect(await set("saved", 1)).toEqual({ version: 1 })
    expect(await leadNow()).toEqual(before)
    expect(await db.$count(leadEvents)).toBe(0)
  })

  test("changed on another device: a conflict, and nothing changes", async () => {
    await given("new", { version: 2 })
    const before = await leadNow()
    for (const status of ["saved", "new"] as const)
      await expect(set(status, 1)).rejects.toMatchObject({ code: "CONFLICT" })
    expect(await leadNow()).toEqual(before)
  })

  test("one that is gone", async () => {
    await expect(set("saved", 1)).rejects.toMatchObject({ code: "NOT_FOUND" })
  })

  test("a wrong tap on contacted is taken back, a module's word isn't", async () => {
    await given("new")
    const before = Date.now()
    await set("contacted", 1)
    const { contactedAt, contactedBy } = (await leadNow()) ?? {}
    expect(contactedBy).toBe("owner")
    // Now, and the timeline has the same moment.
    expect(contactedAt?.getTime()).toBeGreaterThanOrEqual(before)
    const [line] = await db.select().from(leadEvents)
    expect(line?.at).toEqual(contactedAt)
    await set("new", 2)
    expect((await leadNow())?.contactedAt).toBeNull()
    await moveLead(db, { leadId, to: "contacted", by: "outreach", at: DEC })
    await set("saved", 4)
    expect((await leadNow())?.contactedAt).toEqual(DEC)
  })

  test("nobody but the owner", async () => {
    await given("new")
    await expect(
      call(
        setStatus,
        { leadId, status: "saved", expectedVersion: 1 },
        { context: callOf({ db }) }
      )
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" })
  })

  test("logged once, by the owner, and nothing about anybody", async () => {
    await given("new")
    const logs = captureLogs()
    await set("saved", 1)
    await set("saved", 2)
    const moves = logs.lines.filter(({ event }) => event === "leads.lead.moved")
    expect(moves).toHaveLength(1)
    logs.expectLogged("leads.lead.moved", {
      level: "info",
      leadId,
      from: "new",
      to: "saved",
      by: "owner",
    })
    expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
  })
})
