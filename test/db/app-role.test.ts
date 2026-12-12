import pg from "pg"
import { afterAll, describe, expect, test } from "vite-plus/test"
import { timedQuery } from "#/modules/foundation"
import { captureLogs } from "#test/support/logs.ts"

// DN-5 acceptance, against the dev branch as the app role: it can read and
// write what it is granted and nothing more, and timedQuery logs real
// Postgres failures with their SQLSTATE code.
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 2,
  connectionTimeoutMillis: 10_000,
})
afterAll(() => pool.end())

const run = (sql: string) =>
  timedQuery("test.app-role.probe", () => pool.query(sql))

describe("the app role", () => {
  test("answers select 1, as app", async () => {
    const { rows } = await run("select 1 as one, current_user as role")
    expect(rows).toEqual([{ one: 1, role: "app" }])
  })

  test.each([
    ["create a table", "create table probe_t (id int)"],
    ["create a temporary table", "create temp table probe_t (id int)"],
    ["create a schema", "create schema probe_s"],
    ["read password hashes", "select rolpassword from pg_authid"],
    ["create a role", "create role probe_r"],
  ])("cannot %s (42501, logged)", async (_, sql) => {
    const logs = captureLogs()
    await expect(run(sql)).rejects.toMatchObject({
      name: "DbQueryError",
      code: "42501",
    })
    logs.expectLogged("foundation.db.failed", {
      query: "test.app-role.probe",
      code: "42501",
      errorName: "DatabaseError",
    })
  })

  test("a query of 500 ms or more logs foundation.db.slow", async () => {
    const logs = captureLogs()
    await run("select pg_sleep(0.6)")
    logs.expectLogged("foundation.db.slow", {
      query: "test.app-role.probe",
      durationMs: expect.any(Number),
    })
  })
})
