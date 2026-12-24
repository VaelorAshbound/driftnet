import { drizzle } from "drizzle-orm/node-postgres"
import pg from "pg"
import { afterAll, beforeEach, expect, test } from "vite-plus/test"
import { countHourly, startOver } from "#/modules/foundation/auth/hourly.ts"

// Where it is real: several connections to one Postgres, as the app role.
// What it is for is tested in test/account.test.ts.
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: 5,
  connectionTimeoutMillis: 8_000,
})
const db = drizzle(pool)
beforeEach(async () => {
  await startOver(db, "reset-link")
})
afterAll(async () => {
  await startOver(db, "reset-link")
  await pool.end()
})

test(
  "asking all at once gets no more than the hour's three",
  { timeout: 30_000 },
  async () => {
    const waits = await Promise.all(
      Array.from({ length: 10 }, () => countHourly(db, "reset-link", 3))
    )
    expect(waits.filter((seconds) => seconds === 0)).toHaveLength(3)
  }
)
