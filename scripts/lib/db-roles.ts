// SQL for the limited role the app connects as (SPEC-foundation §7: the app
// connects as a limited role, migrations run as the owner). The role is
// created with SQL, not the Neon API or CLI: a role made there joins
// neon_superuser (create databases and roles, bypass row security). Its
// password comes from Neon's API (reset-password). That API refuses a role
// with no password, and Neon refuses a pre-hashed SCRAM verifier, so the role
// first gets a random throwaway password in SQL, replaced at once: a
// statement log can hold only a dead password. Its limits (time, connections,
// functions) are in db/migrations: every database gets the same ones.

export const APP_ROLE = "app"
/** Owns the database and its tables; only migrations connect as it. */
export const OWNER_ROLE = "driftnet_owner"

export function ident(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) {
    throw new Error(`not a plain SQL name: ${JSON.stringify(name)}`)
  }
  return `"${name}"`
}

type Names = { database: string; owner: string }

export function appGrantsSql(opts: Names): string[] {
  const app = ident(APP_ROLE)
  const db = ident(opts.database)
  const owner = ident(opts.owner)
  const defaults = `ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} IN SCHEMA public GRANT`
  return [
    `REVOKE ALL ON DATABASE ${db} FROM PUBLIC`,
    `GRANT CONNECT ON DATABASE ${db} TO ${app}`,
    "REVOKE CREATE ON SCHEMA public FROM PUBLIC",
    `GRANT USAGE ON SCHEMA public TO ${app}`,
    `${defaults} SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${app}`,
    `${defaults} USAGE, SELECT ON SEQUENCES TO ${app}`,
  ]
}

export function appRoleSql(opts: Names): string[] {
  return [
    `CREATE ROLE ${ident(APP_ROLE)} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`,
    ...appGrantsSql(opts),
  ]
}

export function throwawayPasswordSql(password: string): string {
  if (!/^[A-Za-z0-9_-]{20,}$/.test(password)) {
    throw new Error("throwaway password must be 20+ URL-safe characters")
  }
  return `ALTER ROLE ${ident(APP_ROLE)} PASSWORD '${password}'`
}
