// Connects as the owner role and runs what a database is missing. Used by
// pnpm db:migrate and by CI (scripts/ci-neon-branch.ts).
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net"
import pg from "pg"
import { OWNER_ROLE } from "./db-roles.ts"
import { applyMigrations, readMigrations } from "./migrations.ts"

/** The names of the migrations it ran. */
export async function migrate(url: string): Promise<string[]> {
  // Neon is far away (gotchas, "Node gives each resolved address 250 ms").
  setDefaultAutoSelectFamilyAttemptTimeout(2500)
  const client = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: 20_000,
  })
  // A dropped connection also fails the query that was running, which says
  // so; without a listener it ends the process first.
  client.on("error", () => undefined)
  try {
    await client.connect()
    const { rows } = await client.query<{ role: string }>(
      "select current_user as role"
    )
    // A table made by another role gives the app no rights on it.
    if (rows[0]?.role !== OWNER_ROLE)
      throw new Error(
        `migrations run as ${OWNER_ROLE}, not ${rows[0]?.role ?? "nobody"}`
      )
    return await applyMigrations(client, readMigrations())
  } finally {
    await client.end().catch(() => undefined)
  }
}
