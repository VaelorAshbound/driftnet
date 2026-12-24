import { drizzle } from "drizzle-orm/node-postgres"
import { eq } from "drizzle-orm"
import pg from "pg"
import { afterAll, beforeAll, beforeEach, expect, test } from "vite-plus/test"
import { settings } from "../../src/modules/foundation/schema.ts"
import { saveSettings } from "../../src/modules/foundation/settings/settings.ts"

// DN-22 acceptance, where the races are real: many connections to one
// Postgres, as the app role. The rest is in
// src/modules/foundation/settings/settings.test.ts.
const RIVALS = 10
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
  idleTimeoutMillis: 0,
})
const db = drizzle({ client: pool })
const goals = eq(settings.section, "goals")
let before: (typeof settings.$inferSelect)[]

beforeAll(async () => {
  const all = Array.from({ length: RIVALS }, () => pool.connect())
  for (const client of await Promise.all(all)) client.release()
  before = await db.select().from(settings).where(goals)
})
beforeEach(() => db.delete(settings).where(goals))
afterAll(async () => {
  await db.delete(settings).where(goals)
  if (before.length > 0) await db.insert(settings).values(before)
  await pool.end()
})

/** Every device saves its own number at the same moment. */
async function allSave(expectedVersion: number) {
  const saves = await Promise.allSettled(
    Array.from({ length: RIVALS }, (_, index) =>
      saveSettings(db, {
        section: "goals",
        patch: { monthlyTargetsCents: [index + 1] },
        expectedVersion,
      })
    )
  )
  const refused = saves.filter(({ status }) => status === "rejected")
  const [row] = await db.select().from(settings).where(goals)
  return {
    refused: refused.map((one) => (one as PromiseRejectedResult).reason.code),
    winner: saves.findIndex(({ status }) => status === "fulfilled") + 1,
    row,
  }
}

test.each([
  ["the first save", 0],
  ["a later one", 1],
])("%s from ten devices at once: one wins", async (_, version) => {
  if (version === 1) await allSave(0)
  const { refused, winner, row } = await allSave(version)
  expect(refused).toEqual(Array(RIVALS - 1).fill("CONFLICT"))
  expect(row).toMatchObject({
    value: { monthlyTargetsCents: [winner] },
    version: version + 1,
  })
})
