import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  addLeadEvent,
  type LeadEventInput,
  type LeadStatus,
  moveLead,
  readLead,
} from "#/modules/leads"
import { freshDatabase } from "../../../../test/support/database.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadEvents, leads } from "../schema.ts"

const NOV = new Date("2026-11-01")
const DEC = new Date("2026-12-01")
const leadId = newId<"Lead">()

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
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
const contacted = () =>
  moveLead(db, { leadId, to: "contacted", by: "outreach", at: DEC })
const leadNow = async () => {
  const [row] = await db.select().from(leads).where(eq(leads.id, leadId))
  return row
}

describe("moveLead", () => {
  test("forward: the status, the day, the version and a line in the timeline", async () => {
    await given("saved")
    expect(await contacted()).toEqual({
      ok: true,
      changed: true,
      status: "contacted",
    })
    expect(await leadNow()).toMatchObject({
      status: "contacted",
      contactedAt: DEC,
      contactedBy: "outreach",
      version: 2,
    })
    expect(await db.select().from(leadEvents)).toMatchObject([
      { leadId, type: "leads.moved", at: DEC, title: "Contacted" },
    ])
  })

  test("sent again, or further already: nothing changes", async () => {
    await given("new")
    await contacted()
    const before = await leadNow()
    expect(await contacted()).toEqual({
      ok: true,
      changed: false,
      status: "contacted",
    })
    expect(await leadNow()).toEqual(before)
    expect(await db.$count(leadEvents)).toBe(1)
  })

  test("the owner had set it by hand: from now on it is sure", async () => {
    await given("contacted", { contactedAt: NOV, contactedBy: "owner" })
    expect(await contacted()).toMatchObject({ ok: true, changed: false })
    expect(await leadNow()).toMatchObject({
      contactedAt: NOV,
      contactedBy: "outreach",
      version: 1,
    })
  })

  test("there and back again: each move has its line", async () => {
    await given("contacted")
    for (const to of ["lost", "talking", "won"] as const)
      await moveLead(db, { leadId, to, by: "pipeline", at: DEC })
    const lines = await db.select().from(leadEvents).orderBy(leadEvents.key)
    expect(lines.map(({ title }) => title)).toEqual(["Lost", "Talking", "Won"])
  })

  test("lost, talking and lost again: each one counts", async () => {
    await given("contacted")
    for (const to of ["lost", "talking", "lost"] as const)
      expect(
        await moveLead(db, { leadId, to, by: "pipeline", at: DEC })
      ).toEqual({ ok: true, changed: true, status: to })
    expect(await db.$count(leadEvents)).toBe(3)
  })

  test.each([
    ["a move", { status: "new" }],
    [
      "one that only makes it sure",
      { status: "won", contactedAt: NOV, contactedBy: "owner" },
    ],
  ] as const)(
    "no other lead is touched by %s",
    async (_, { status, ...more }) => {
      const other = {
        id: newId<"Lead">(),
        kind: "person",
        name: "Jordan",
      } as const
      const row = {
        ...other,
        lastSeenAt: NOV,
        changedAt: NOV,
        status: "dismissed",
      } as const
      // It comes first: a query that asks for no lead in particular gets it.
      const [before] = await db.insert(leads).values(row).returning()
      await given(status, more)
      expect(await contacted()).toMatchObject({ ok: true })
      const [after] = await db
        .select()
        .from(leads)
        .where(eq(leads.id, other.id))
      expect(after).toEqual(before)
    }
  )

  test("a dismissed one, or none: refused, and nothing changes", async () => {
    expect(await contacted()).toEqual({ ok: false, reason: "NOT_FOUND" })
    await given("dismissed")
    const before = await leadNow()
    expect(await contacted()).toEqual({ ok: false, reason: "DISMISSED" })
    expect(await leadNow()).toEqual(before)
    expect(await db.$count(leadEvents)).toBe(0)
  })

  test("logged: from, to and by, and nothing about anybody", async () => {
    await given("new")
    const logs = captureLogs()
    await contacted()
    logs.expectLogged("leads.lead.moved", {
      level: "info",
      leadId,
      from: "new",
      to: "contacted",
      by: "outreach",
    })
    await contacted()
    expect(logs.lines).toHaveLength(1)
    await db.update(leads).set({ status: "dismissed" })
    await contacted()
    logs.expectLogged("leads.move.refused", {
      level: "warn",
      leadId,
      by: "outreach",
      reason: "DISMISSED",
    })
    expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
  })
})

test("who set it is ours: readLead doesn't tell", async () => {
  await given("new")
  await contacted()
  const answer = await readLead(db, leadId)
  expect(answer.ok && answer.lead).not.toHaveProperty("contactedBy")
})

describe("addLeadEvent", () => {
  const event: LeadEventInput = {
    leadId,
    type: "outreach.first-message-sent",
    key: "message-1",
    at: DEC,
    title: "First message sent",
    detail: "By email",
    url: "/leads",
  }

  test("sent twice it is one line, with other words it is refused", async () => {
    await given("contacted")
    expect(await addLeadEvent(db, event)).toEqual({ ok: true, isNew: true })
    expect(await addLeadEvent(db, event)).toEqual({ ok: true, isNew: false })
    const others = [
      { at: NOV },
      { title: "Another" },
      { detail: "By post" },
      { url: "/jobs" as const },
    ]
    for (const other of others)
      expect(await addLeadEvent(db, { ...event, ...other })).toEqual({
        ok: false,
        reason: "IDEMPOTENCY_KEY_REUSED",
      })
    const { detail: _, url: __, ...short } = event
    expect(await addLeadEvent(db, short)).toMatchObject({ ok: false })
    expect(await db.select().from(leadEvents)).toMatchObject([event])
  })

  test("another key, another type or another lead is another line", async () => {
    await given("contacted")
    const other = newId<"Lead">()
    await db.insert(leads).values({
      id: other,
      kind: "person",
      name: "Jordan",
      lastSeenAt: NOV,
      changedAt: NOV,
    })
    const lines = [
      event,
      { ...event, key: "message-2" },
      { ...event, type: "inbox.reply" as const },
      { ...event, leadId: other },
    ]
    for (const isNew of [true, false])
      for (const [i, line] of lines.entries())
        expect(await addLeadEvent(db, { ...line, title: `${i}` })).toEqual({
          ok: true,
          isNew,
        })
  })

  test("cut in the middle of an emoji, it is still the same line", async () => {
    await given("contacted")
    const half = "👍".slice(0, 1)
    const cut = { ...event, title: `Fine ${half}`, detail: `Yes ${half}` }
    expect(await addLeadEvent(db, cut)).toEqual({ ok: true, isNew: true })
    expect(await addLeadEvent(db, cut)).toEqual({ ok: true, isNew: false })
  })

  test("only what is needed", async () => {
    await given("contacted")
    const { detail: _, url: __, ...short } = event
    expect(await addLeadEvent(db, short)).toEqual({ ok: true, isNew: true })
    expect(await addLeadEvent(db, short)).toEqual({ ok: true, isNew: false })
  })

  test("a lead that is gone", async () => {
    expect(await addLeadEvent(db, event)).toEqual({
      ok: false,
      reason: "NOT_FOUND",
    })
  })

  test.each([
    ["a title over 120", { title: "a".repeat(121) }],
    ["a detail over 500", { detail: "a".repeat(501) }],
    ["another site", { url: "//evil.example" as const }],
    ["another site, for a browser", { url: "/\\evil.example" as const }],
    ["one behind a tab", { url: "/\t/evil.example" as const }],
    ["one behind a new line", { url: "/\n/evil.example" as const }],
  ])("the database refuses %s", async (_, wrong) => {
    await given("contacted")
    await expect(addLeadEvent(db, { ...event, ...wrong })).rejects.toThrow(
      "leads.add-event"
    )
  })
})
