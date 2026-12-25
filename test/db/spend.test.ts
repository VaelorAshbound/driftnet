import { drizzle } from "drizzle-orm/node-postgres"
import { eq, gte, like, sql } from "drizzle-orm"
import pg from "pg"
import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test"
import { recordSpend } from "../../src/modules/foundation/ai-spend/bills.ts"
import { monthOf } from "../../src/modules/foundation/ai-spend/ledger.ts"
import { centsOf } from "../../src/modules/foundation/ai-spend/money.ts"
import { runAi } from "../../src/modules/foundation/ai-spend/run.ts"
import { settings, spendEntries } from "../../src/modules/foundation/schema.ts"
import { draft, fakeAi } from "../support/ai.ts"

// DN-24 acceptance, where the races are real: many connections to one
// Postgres, as the app role. The rest is in
// src/modules/foundation/ai-spend/*.test.ts.
const RIVALS = 20
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
  idleTimeoutMillis: 0,
})
const db = drizzle({ client: pool })
const mine = `test-${crypto.randomUUID()}`
const cap = eq(settings.section, "spend")
let before: (typeof settings.$inferSelect)[]

/** So much, on top of what this month has cost already. */
async function leave(cents: number) {
  const [spent] = await db
    .select({ micros: sql`coalesce(sum(micros), 0)`.mapWith(Number) })
    .from(spendEntries)
    .where(gte(spendEntries.createdAt, monthOf(new Date())))
  const capCents = centsOf(spent?.micros ?? 0) + cents
  await db.delete(settings).where(cap)
  await db.insert(settings).values({ section: "spend", value: { capCents } })
}

const myEntries = () =>
  db
    .select()
    .from(spendEntries)
    .where(like(spendEntries.key, `${mine}%`))
const forget = () =>
  db.delete(spendEntries).where(like(spendEntries.key, `${mine}%`))

beforeAll(async () => {
  const all = Array.from({ length: RIVALS }, () => pool.connect())
  for (const client of await Promise.all(all)) client.release()
  before = await db.select().from(settings).where(cap)
})
beforeEach(forget)
afterAll(async () => {
  await forget()
  await db.delete(settings).where(cap)
  if (before.length > 0) await db.insert(settings).values(before)
  await pool.end()
})

const atOnce = <T>(work: (nth: number) => Promise<T>) =>
  Promise.all(Array.from({ length: RIVALS }, (_, nth) => work(nth)))

test("20 calls at once with a cent left: one goes out", async () => {
  await leave(1)
  const { ai, calls } = fakeAi(() => ({ cost: 0.01 }))
  const answers = await atOnce((nth) =>
    runAi(
      { db, ai },
      draft,
      { name: "Jane Sample" },
      {
        idempotencyKey: `${mine}-${nth}`,
      }
    )
  )
  expect(calls).toHaveLength(1)
  expect(answers.filter(({ ok }) => ok)).toHaveLength(1)
  expect(
    answers.filter((one) => !one.ok && one.reason === "SPEND_CAP_REACHED")
  ).toHaveLength(RIVALS - 1)
  expect(await myEntries()).toMatchObject([
    { status: "settled", micros: 10_000 },
  ])
})

test("20 times the same call at once: it is paid once", async () => {
  await leave(100)
  let answer: () => void = () => undefined
  const others = new Promise<void>((resolve) => (answer = resolve))
  const { ai, calls } = fakeAi(async () => {
    await others
    return {}
  })
  let refused = 0
  const answers = await atOnce(() =>
    runAi(
      { db, ai },
      draft,
      { name: "Jane Sample" },
      {
        idempotencyKey: mine,
      }
    ).catch((error: unknown) => {
      if (++refused === RIVALS - 1) answer()
      return error
    })
  )
  expect(calls).toHaveLength(1)
  expect(
    answers.filter((one) => (one as { code?: string }).code === "CONFLICT")
  ).toHaveLength(RIVALS - 1)
  expect(await myEntries()).toHaveLength(1)
})

test("20 times the same bill at once: it is counted once", async () => {
  const bill = { service: "email", cents: 1, idempotencyKey: mine } as const
  await atOnce(() => recordSpend(db, bill))
  expect(await myEntries()).toMatchObject([{ micros: 10_000, task: null }])
})
