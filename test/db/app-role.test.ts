import pg from "pg"
import { afterAll, describe, expect, test } from "vite-plus/test"
import { timedQuery } from "#/modules/foundation"
import { captureLogs } from "#test/support/logs.ts"
import { migrate } from "../../scripts/lib/migrate.ts"

// DN-5 acceptance, against the dev branch as the app role (setup.ts checks
// the role): it can read and write what it is granted and nothing more,
// and timedQuery logs real Postgres failures with their SQLSTATE code.
// Each probe runs in a transaction that is rolled back, so a probe that
// wrongly succeeds leaves nothing behind.
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: 2,
  // Below the 10 s test timeout, so a slow connect fails as itself.
  connectionTimeoutMillis: 8_000,
})
afterAll(() => pool.end())

async function run(sql: string) {
  const client = await pool.connect()
  try {
    await client.query("begin")
    return await timedQuery("test.app-role.probe", () => client.query(sql))
  } finally {
    await client.query("rollback")
    client.release()
  }
}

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
    ["change a table", "alter table idempotency_keys add column probe int"],
    ["drop a table", "drop table idempotency_keys"],
    ["empty a table at once", "truncate idempotency_keys"],
    ["hide a migration", "delete from _void_migrations"],
    ["invent a migration", "insert into _void_migrations values ('a', 'b')"],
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

  test("may read which migrations ran, but not run any", async () => {
    const { rows } = await run("select name from _void_migrations")
    expect(rows.length).toBeGreaterThan(0)
    await expect(migrate(process.env.TEST_DATABASE_URL ?? "")).rejects.toThrow(
      "migrations run as driftnet_owner, not app"
    )
  })

  test("can't make or remove the owner's account, only use it", async () => {
    const { rows } = await run(
      `select table_name as "table", string_agg(privilege_type, ' ' order by privilege_type) as rights
        from information_schema.role_table_grants
        where grantee = 'app' and table_name in ('users', 'accounts', 'two_factors', 'sessions', 'verifications', 'rate_limits', 'passkeys')
        group by table_name order by table_name`
    )
    const look = "SELECT"
    const everything = "DELETE INSERT SELECT UPDATE"
    expect(rows).toEqual([
      { table: "accounts", rights: look },
      { table: "passkeys", rights: everything },
      { table: "rate_limits", rights: everything },
      { table: "sessions", rights: everything },
      { table: "two_factors", rights: look },
      { table: "users", rights: look },
      { table: "verifications", rights: everything },
    ])
  })

  test("changes only these columns of the account", async () => {
    const { rows } = await run(
      `select table_name as "table", string_agg(column_name, ' ' order by column_name) as columns
        from information_schema.role_column_grants
        where grantee = 'app' and privilege_type = 'UPDATE' and table_name in ('users', 'accounts', 'two_factors')
        group by table_name order by table_name`
    )
    expect(rows).toEqual([
      { table: "accounts", columns: "password updated_at" },
      {
        table: "two_factors",
        columns: "backup_codes failed_verification_count locked_until",
      },
      { table: "users", columns: "email updated_at" },
    ])
  })

  test("is stopped after 10 seconds, and has at most 120 connections", async () => {
    const { rows } = await run(
      "select current_setting('statement_timeout') as time, rolconnlimit as connections from pg_roles where rolname = current_user"
    )
    expect(rows).toEqual([{ time: "10s", connections: 120 }])
  })

  test("gets no right by itself on a function a migration makes", async () => {
    // Without a row here, Postgres lets everyone run it.
    const { rows } = await run(
      "select defaclacl::text as rights from pg_default_acl where defaclrole = 'driftnet_owner'::regrole and defaclobjtype = 'f'"
    )
    expect(rows).toEqual([{ rights: "{driftnet_owner=X/driftnet_owner}" }])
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
