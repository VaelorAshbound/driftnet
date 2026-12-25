import { drizzle } from "drizzle-orm/node-postgres"
import { eq } from "drizzle-orm"
import pg from "pg"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
} from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { addLeadEvent, type LeadId, moveLead } from "#/modules/leads"
import { leadEvents, leads } from "../../src/modules/leads/schema.ts"
import { setStatus } from "../../src/modules/leads/status/move.ts"

// DN-67 acceptance, where the races are real. The rest is in
// src/modules/leads/status/.
const RIVALS = 8
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
  idleTimeoutMillis: 0,
})
const db = drizzle({ client: pool })
const NOW = new Date("2026-12-01")

beforeAll(async () => {
  const all = Array.from({ length: RIVALS }, () => pool.connect())
  for (const client of await Promise.all(all)) client.release()
})
afterAll(() => pool.end())

let leadId: LeadId
beforeEach(async () => {
  leadId = newId<"Lead">()
  await db.insert(leads).values({
    id: leadId,
    kind: "business",
    name: "Larkhaven Bakery",
    lastSeenAt: NOW,
    changedAt: NOW,
  })
})
afterEach(() => db.delete(leads).where(eq(leads.id, leadId)))

const contact = () =>
  moveLead(db, { leadId, to: "contacted", by: "outreach", at: NOW })
const dismiss = () =>
  db.update(leads).set({ status: "dismissed" }).where(eq(leads.id, leadId))

const CHANGES = {
  dismiss: "update leads set status = 'dismissed'",
  delete: "delete from leads",
}
/** Runs `then` while somebody else holds the lead and hasn't said yet what
 *  becomes of it. */
async function whileHeld<T>(
  what: "dismiss" | "delete",
  then: () => Promise<T>
) {
  const other = await pool.connect()
  try {
    await other.query("begin")
    const { rows } = await other.query(
      `${CHANGES[what]} where id = $1 returning pg_backend_pid() as pid`,
      [leadId]
    )
    const answer = then()
    await expect
      .poll(
        async () => {
          const waiting = await pool.query(
            "select 1 from pg_stat_activity where $1 = any(pg_blocking_pids(pid))",
            [rows[0]?.pid]
          )
          return waiting.rows.length
        },
        { timeout: 6_000 }
      )
      .toBe(1)
    await other.query("commit")
    return await answer
  } finally {
    // Only does something when the wait above failed.
    await other.query("rollback")
    other.release()
  }
}

test("a dismissal first: the move waits for it and is refused", async () => {
  const answer = await whileHeld("dismiss", contact)
  expect(answer).toEqual({ ok: false, reason: "DISMISSED" })
  const [lead] = await db.select().from(leads).where(eq(leads.id, leadId))
  expect(lead).toMatchObject({ status: "dismissed", contactedAt: null })
})

test("a deletion first: the move and the event find nothing", async () => {
  const row = {
    id: leadId,
    kind: "business",
    name: "L",
    lastSeenAt: NOW,
    changedAt: NOW,
  } as const
  const gone = { ok: false, reason: "NOT_FOUND" }
  expect(await whileHeld("delete", contact)).toEqual(gone)
  await db.insert(leads).values(row)
  const event = {
    leadId,
    type: "inbox.reply",
    key: "1",
    at: NOW,
    title: "R",
  } as const
  expect(await whileHeld("delete", () => addLeadEvent(db, event))).toEqual(gone)
})

test("both at once: contacted only when the move came first", async () => {
  const [answer] = await Promise.all([contact(), dismiss()])
  const [lead] = await db.select().from(leads).where(eq(leads.id, leadId))
  expect(lead?.status).toBe("dismissed")
  expect(lead?.contactedAt).toEqual(answer.ok ? NOW : null)
})

test("one move from many calls: it happens once", async () => {
  const answers = await Promise.all(Array.from({ length: RIVALS }, contact))
  const changed = answers.filter((answer) => answer.ok && answer.changed)
  expect(changed).toHaveLength(1)
  expect(await db.$count(leadEvents, eq(leadEvents.leadId, leadId))).toBe(1)
})

test("the owner on many devices at once: one is first, the others hear it", async () => {
  const answers = await Promise.all(
    Array.from({ length: RIVALS }, (_, i) =>
      setStatus(db, {
        leadId,
        status: i % 2 === 0 ? "saved" : "dismissed",
        expectedVersion: 1,
      })
    )
  )
  expect(answers.filter((answer) => answer.ok)).toEqual([
    { ok: true, version: 2 },
  ])
  expect(answers.filter((answer) => !answer.ok)).toEqual(
    Array.from({ length: RIVALS - 1 }, () => ({
      ok: false,
      reason: "CONFLICT",
    }))
  )
  expect(await db.$count(leadEvents, eq(leadEvents.leadId, leadId))).toBe(1)
})

test("one event from many calls: one line", async () => {
  const event = {
    leadId,
    type: "inbox.reply",
    key: "message-1",
    at: NOW,
    title: "They replied",
  } as const
  const answers = await Promise.all(
    Array.from({ length: RIVALS }, () => addLeadEvent(db, event))
  )
  expect(answers.every((answer) => answer.ok)).toBe(true)
  expect(answers.filter((answer) => answer.ok && answer.isNew)).toHaveLength(1)
  expect(await db.$count(leadEvents, eq(leadEvents.leadId, leadId))).toBe(1)
})
