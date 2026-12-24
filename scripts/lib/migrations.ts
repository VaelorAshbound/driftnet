// Runs db/migrations as Void does (same table, same names, one transaction
// per file), so `void db status` agrees. Void's own runner can't be used:
// `void db migrate` connects as the app role from .env, which may not change
// tables, and with --remote it needs a saved Cloudflare login, which CI has
// not (ADR 0006).
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

export type Migration = { name: string; sql: string }

/** pg's Client is one. `sql` without values may hold several statements. */
export type SqlClient = {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[] }>
}

/** Oldest first: the file names start with their time. */
export function readMigrations(dir = "db/migrations"): Migration[] {
  const names = readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .toSorted()
  const journal = JSON.parse(
    readFileSync(join(dir, "meta", "_journal.json"), "utf8")
  ) as { entries: { tag: string }[] }
  const known = journal.entries.map(({ tag }) => `${tag}.sql`)
  // drizzle-kit reads the journal, we read the files.
  if (known.join() !== names.join())
    throw new Error(
      "db/migrations and its meta/_journal.json don't list the same files"
    )
  return names.map((name) => ({
    name,
    sql: readFileSync(join(dir, name), "utf8"),
  }))
}

const reason = (error: unknown) =>
  error instanceof Error ? error.message : "unknown error"

/** Runs what this database hasn't had yet, as the owner role; gives the
 *  names. */
export async function applyMigrations(
  client: SqlClient,
  migrations: readonly Migration[]
): Promise<string[]> {
  await client.query(
    "create table if not exists _void_migrations (name text primary key, applied_at text not null)"
  )
  const { rows } = await client.query("select name from _void_migrations")
  const applied = rows.map((row) => (row as { name: string }).name)
  const ours = migrations.map(({ name }) => name)
  const unknown = applied.filter((name) => !ours.includes(name))
  if (unknown.length > 0)
    throw new Error(
      `this database has had ${unknown.join(", ")}, which isn't in db/migrations here`
    )
  const pending = migrations.filter(({ name }) => !applied.includes(name))
  for (const { name, sql } of pending) {
    await client.query("begin")
    try {
      // A table in use makes it wait, and every query after it waits too.
      await client.query("set local lock_timeout = '5s'")
      await client.query(sql)
      await client.query("insert into _void_migrations values ($1, $2)", [
        name,
        new Date().toISOString(),
      ])
    } catch (error) {
      // A rollback on a dead connection would hide the error that matters.
      await client.query("rollback").catch(() => undefined)
      throw new Error(`${name} failed, nothing of it stays: ${reason(error)}`, {
        cause: error,
      })
    }
    await client.query("commit").catch((error: unknown) => {
      throw new Error(
        `${name} may have run, though its commit failed (run this again to see): ${reason(error)}`,
        { cause: error }
      )
    })
  }
  return pending.map(({ name }) => name)
}
