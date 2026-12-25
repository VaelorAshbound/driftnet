import { call } from "@orpc/server"
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { callOf } from "#test/support/context.ts"
import { freshDatabase } from "#test/support/database.ts"
import { captureLogs } from "#test/support/logs.ts"
import { foundationRouter } from "../api/router.ts"
import { settings, spendEntries } from "../schema.ts"

const NOW = new Date("2026-12-15T12:00:00Z")
beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: NOW }))
afterEach(() => void vi.useRealTimers())

type Entry = Partial<typeof spendEntries.$inferInsert>

async function owned(...entries: Entry[]) {
  const db = await freshDatabase()
  if (entries.length > 0)
    await db.insert(spendEntries).values(
      entries.map((entry, nth) => ({
        service: "openrouter" as const,
        key: `${nth}`,
        status: "settled" as const,
        micros: 10_000,
        createdAt: NOW,
        ...entry,
      }))
    )
  const context = callOf({
    db,
    readSession: async () => ({
      cookies: [],
      session: {
        ownerId: newId(),
        sessionId: newId(),
        method: "passkey" as const,
        expiresAt: new Date(NOW.getTime() + 60 * 60_000),
      },
    }),
  })
  const { spend } = foundationRouter
  return {
    db,
    summary: (month?: string) =>
      call(spend.summary, month ? { month } : {}, { context }),
    setCap: (capCents: number, expectedVersion: number) =>
      call(spend.setCap, { capCents, expectedVersion }, { context }),
  }
}

const draft = { task: "outreach.draft" }

test("before anything was spent, and without a cap", async () => {
  const { summary } = await owned()
  expect(await summary()).toEqual({
    month: "2026-12",
    months: ["2026-12"],
    asOf: NOW,
    capCents: 0,
    version: 0,
    spentCents: 0,
    unknownCents: 0,
    heldCents: 0,
    heldCalls: 0,
    byService: [],
    byTask: [],
  })
})

test("spent, held and unknown, by service and by task", async () => {
  const { summary } = await owned(
    { ...draft, micros: 30_000 },
    { ...draft, micros: 5_000, status: "unknown" },
    { ...draft, micros: 40_000, status: "held" },
    // Turned away: it cost nothing and isn't a call that did something.
    { ...draft, micros: 0 },
    { task: "audit.look", micros: 90_000 },
    { service: "email", micros: 400 },
    { service: "neon", micros: 0 }
  )
  expect(await summary()).toMatchObject({
    // 125,400 millionths: a part of a cent counts as one.
    spentCents: 13,
    unknownCents: 1,
    heldCents: 4,
    heldCalls: 1,
    byService: [
      { service: "openrouter", cents: 13 },
      { service: "email", cents: 1 },
    ],
    byTask: [
      { task: "audit.look", cents: 9, calls: 1 },
      { task: "outreach.draft", cents: 4, calls: 2 },
    ],
  })
})

test("a month is UTC's, from its first moment to its last", async () => {
  const { summary } = await owned(
    { createdAt: new Date("2026-11-30T23:59:59.999Z") },
    { createdAt: new Date("2026-12-01T00:00:00Z"), micros: 20_000 },
    { createdAt: new Date("2025-12-31T23:59:59Z"), micros: 70_000 }
  )
  const months = ["2026-12", "2026-11", "2025-12"]
  expect(await summary()).toMatchObject({ spentCents: 2, months })
  expect(await summary("2026-11")).toMatchObject({ spentCents: 1, months })
  expect(await summary("2025-12")).toMatchObject({ spentCents: 7, months })
  expect(await summary("2026-10")).toMatchObject({ spentCents: 0, months })
})

test.each(["2026-13", "2026-1", "yesterday"])(
  "%s is no month",
  async (month) => {
    const { summary } = await owned()
    await expect(summary(month)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    })
  }
)

test("a cap is kept, and one from an older version is refused", async () => {
  const logs = captureLogs()
  const { summary, setCap } = await owned()
  expect(await setCap(6000, 0)).toEqual({ version: 1 })
  expect(await summary()).toMatchObject({ capCents: 6000, version: 1 })
  await expect(setCap(9000, 0)).rejects.toMatchObject({ code: "CONFLICT" })
  expect(await setCap(0, 1)).toEqual({ version: 2 })
  expect(await summary()).toMatchObject({ capCents: 0, version: 2 })
  logs.expectLogged("foundation.settings.updated", { section: "spend" })
  logs.expectLogged("foundation.settings.conflict", { section: "spend" })
})

test.each([100_001, -1, 0.5])("%d cents is no cap", async (capCents) => {
  const { setCap } = await owned()
  await expect(setCap(capCents, 0)).rejects.toMatchObject({
    code: "BAD_REQUEST",
  })
})

test("a new cap leaves the rest as it was, also what can't be read", async () => {
  captureLogs()
  const { db, summary, setCap } = await owned()
  const others = { taskCapsCents: { "audit.look": "ten" }, models: { a: "b" } }
  await db
    .insert(settings)
    .values({ section: "spend", value: { capCents: "lots", ...others } })
  expect(await summary()).toMatchObject({ capCents: 0, version: 1 })
  await setCap(5000, 1)
  const [row] = await db.select().from(settings)
  expect(row?.value).toEqual({ capCents: 5000, ...others })
})

test("a call that died is no longer on its way, in any month", async () => {
  const held = { ...draft, status: "held", micros: 20_000 } as const
  const { summary } = await owned(
    { ...held, createdAt: new Date("2026-11-30T23:55:00Z") },
    { ...held, key: "died", createdAt: new Date("2026-12-15T11:52:00Z") },
    { ...held, key: "works", createdAt: new Date("2026-12-15T11:54:00Z") }
  )
  expect(await summary("2026-11")).toMatchObject({
    spentCents: 2,
    unknownCents: 2,
    heldCalls: 0,
  })
  expect(await summary()).toMatchObject({
    spentCents: 2,
    unknownCents: 2,
    heldCents: 2,
    heldCalls: 1,
    byTask: [{ task: "outreach.draft", calls: 1, cents: 2 }],
  })
})
