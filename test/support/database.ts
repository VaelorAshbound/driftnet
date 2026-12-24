// A real Postgres 18 inside the test process (PGlite, ADR 0006): what a
// module's queries run against in unit tests. It has one connection: roles,
// locks and races are for test/db/.
import { PGlite } from "@electric-sql/pglite"
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite"
import { afterAll, beforeAll } from "vite-plus/test"
import { APP_ROLE, appGrantsSql } from "../../scripts/lib/db-roles.ts"
import {
  applyMigrations,
  readMigrations,
  type SqlClient,
} from "../../scripts/lib/migrations.ts"

// One for all the tests of a file: about 240 MB until it is closed. Starting
// takes most of a second, and over five on a busy machine, so it has its own
// time and doesn't use up the first test's.
let postgres: PGlite
beforeAll(async () => {
  postgres = await PGlite.create()
  // The migrations run after the app's role exists.
  await postgres.exec("create role app")
}, 30_000)
afterAll(() => postgres.close())

const client: SqlClient = {
  async query(text, values) {
    if (values) return postgres.query(text, values)
    return (await postgres.exec(text)).at(-1) ?? { rows: [] }
  },
}

/** Nothing in it, not even our migrations. */
export async function emptyPostgres(): Promise<SqlClient> {
  await client.query(
    "reset role; drop schema public cascade; create schema public"
  )
  return client
}

/** Our tables, all empty. */
export async function freshDatabase(): Promise<PgliteDatabase> {
  const empty = await emptyPostgres()
  // As on Neon: a new table is the app's to use, until a migration says no.
  for (const sql of appGrantsSql({ database: "postgres", owner: "postgres" }))
    await empty.query(sql)
  await applyMigrations(empty, readMigrations())
  return drizzle({ client: postgres })
}

/** From here on, only what the app may do (until the next fresh database). */
export async function actAsApp(): Promise<void> {
  await client.query(`set role "${APP_ROLE}"`)
}

/** Prepares what the app may not change itself. */
export async function asTableOwner(work: () => Promise<unknown>) {
  await client.query("reset role")
  await work()
  await actAsApp()
}
