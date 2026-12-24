// A real Postgres 18 inside the test process (PGlite, ADR 0006), empty but
// for our own migrations: what a module's queries run against in unit tests.
// It has one connection: roles, locks and races are for test/db/.
import { PGlite } from "@electric-sql/pglite"
import { sql } from "drizzle-orm"
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite"
import { afterAll, onTestFinished } from "vite-plus/test"
import {
  applyMigrations,
  readMigrations,
  type SqlClient,
} from "../../scripts/lib/migrations.ts"

async function start() {
  const postgres = await PGlite.create()
  // The migrations run after the app's role exists.
  await postgres.exec("create role app")
  const client: SqlClient = {
    async query(text, values) {
      if (values) return postgres.query(text, values)
      return (await postgres.exec(text)).at(-1) ?? { rows: [] }
    },
  }
  return { postgres, client }
}

/** Without our migrations, and closed when the test ends. */
export async function emptyPostgres() {
  const started = await start()
  onTestFinished(() => started.postgres.close())
  return started
}

async function startShared() {
  const { postgres, client } = await start()
  await applyMigrations(client, readMigrations())
  const db = drizzle({ client: postgres })
  const { rows } = await db.execute<{ name: string }>(sql`
    select quote_ident(tablename) as name from pg_tables
    where schemaname = 'public' and tablename <> '_void_migrations'`)
  const tables = rows.map(({ name }) => name).join(", ")
  return { db, tables, close: () => postgres.close() }
}

let shared: ReturnType<typeof startShared> | undefined
afterAll(async () => (await shared)?.close())

/** Every table empty. Starting one takes most of a second and about 240 MB,
 *  so the tests of a file share theirs. */
export async function freshDatabase(): Promise<PgliteDatabase> {
  shared ??= startShared()
  const { db, tables } = await shared
  await db.execute(sql.raw(`truncate ${tables} restart identity cascade`))
  return db
}
