// A real Postgres 18 inside the test process (PGlite, ADR 0006), empty but
// for our own migrations: what a module's queries run against in unit tests.
// It has one connection: roles, locks and races are for test/db/.
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { onTestFinished } from "vite-plus/test"
import {
  applyMigrations,
  readMigrations,
  type SqlClient,
} from "../../scripts/lib/migrations.ts"

/** As the migrations need it: they run after the `app` role exists. */
export async function emptyPostgres() {
  const postgres = await PGlite.create()
  onTestFinished(() => postgres.close())
  await postgres.exec("create role app")
  const client: SqlClient = {
    async query(sql, values) {
      if (values) return postgres.query(sql, values)
      return (await postgres.exec(sql)).at(-1) ?? { rows: [] }
    },
  }
  return { postgres, client }
}

/** Closed when the test ends. */
export async function freshDatabase() {
  const { postgres, client } = await emptyPostgres()
  await applyMigrations(client, readMigrations())
  return drizzle({ client: postgres })
}
