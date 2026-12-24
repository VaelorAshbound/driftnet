// A real Postgres 18 inside the test process (PGlite, ADR 0006): what a
// module's queries run against in unit tests. It has one connection: roles,
// locks and races are for test/db/.
import { randomUUID } from "node:crypto"
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs"
import { PGlite } from "@electric-sql/pglite"
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite"
import { afterAll, beforeAll } from "vite-plus/test"
import { APP_ROLE, appGrantsSql } from "../../scripts/lib/db-roles.ts"
import {
  applyMigrations,
  readMigrations,
  type SqlClient,
} from "../../scripts/lib/migrations.ts"

const CACHE = "node_modules/.cache/driftnet"

/**
 * An empty Postgres. Setting one up takes a second, loading a copy a fifth
 * of that, so the first leaves a copy for all later ones: the mutation test
 * starts hundreds. A new version of PGlite makes its own.
 */
async function newPostgres(): Promise<PGlite> {
  const { version } = JSON.parse(
    readFileSync("node_modules/@electric-sql/pglite/package.json", "utf8")
  ) as { version: string }
  const copy = `${CACHE}/postgres-${version}.tar`
  if (existsSync(copy))
    return PGlite.create({ loadDataDir: new Blob([readFileSync(copy)]) })
  const fresh = await PGlite.create()
  const data = await fresh.dumpDataDir("none")
  // Never half a copy, when several files start at once.
  const mine = `${copy}.${randomUUID()}`
  mkdirSync(CACHE, { recursive: true })
  writeFileSync(mine, await data.bytes())
  renameSync(mine, copy)
  return fresh
}

// One for all the tests of a file: about 240 MB until it is closed. Without
// a copy, starting can take over five seconds on a busy machine, so it has
// its own time and doesn't use up the first test's.
let postgres: PGlite
beforeAll(async () => {
  postgres = await newPostgres()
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
