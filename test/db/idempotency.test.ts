import { randomUUID } from "node:crypto"
import { drizzle } from "drizzle-orm/node-postgres"
import pg from "pg"
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test"
import { claim } from "#/modules/foundation"

// DN-16 acceptance, where the races are real: many connections to one
// Postgres, as the app role. What claim() answers otherwise is tested in
// src/modules/foundation/idempotency/claim.test.ts.
const RIVALS = 10
const scope = `test.${randomUUID()}`
// The rivals, the one holding the key, and the one looking on.
const CONNECTIONS = RIVALS + 2
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: CONNECTIONS,
  idleTimeoutMillis: 0,
})
const db = drizzle({ client: pool })
// Connecting is the slow part from far away: not in the tests' time.
beforeAll(async () => {
  const all = Array.from({ length: CONNECTIONS }, () => pool.connect())
  for (const client of await Promise.all(all)) client.release()
})
afterAll(async () => {
  await pool.query("delete from idempotency_keys where scope = $1", [scope])
  await pool.end()
})

/**
 * Asks for the same work on ten connections while another one holds the key
 * in an open transaction, and ends that when all ten stand in line: they
 * really do run at the same time.
 */
async function race(key: string, end: "commit" | "rollback") {
  const holder = await pool.connect()
  try {
    await holder.query("begin")
    const { rows } = await holder.query<{ pid: number }>(
      "select pg_backend_pid() as pid"
    )
    await claim(drizzle({ client: holder }), { scope, key, payload: 1 })
    const claims = Promise.all(
      Array.from({ length: RIVALS }, () =>
        claim(db, { scope, key, payload: 1 })
      )
    )
    await vi.waitFor(
      async () => {
        // Not on the holder's connection: inside a transaction Postgres
        // keeps showing the first answer of pg_stat_activity.
        const waiting = await pool.query(
          "select 1 from pg_stat_activity where $1 = any(pg_blocking_pids(pid))",
          [rows[0]?.pid]
        )
        expect(waiting.rows).toHaveLength(RIVALS)
      },
      { timeout: 8_000, interval: 100 }
    )
    await holder.query(end)
    return await claims
  } finally {
    // Only does something when the wait above failed.
    await holder.query("rollback")
    holder.release()
  }
}

describe("ten claims of one key at the same moment", () => {
  test("exactly one wins", async () => {
    const claims = await race("free again", "rollback")
    expect(claims.filter((c) => c.ok && !c.replayed)).toHaveLength(1)
    expect(claims.filter((c) => !c.ok && c.reason === "CONFLICT")).toHaveLength(
      RIVALS - 1
    )
  })

  test("none wins when the work is already someone's", async () => {
    const claims = await race("taken", "commit")
    expect(claims.filter((c) => !c.ok && c.reason === "CONFLICT")).toHaveLength(
      RIVALS
    )
  })
})
