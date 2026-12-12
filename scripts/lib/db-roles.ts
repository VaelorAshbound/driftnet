// SQL for the limited role the app connects as (SPEC-foundation §7: the app
// connects as a limited role, migrations run as the owner). The role is
// created with SQL, not the Neon API or CLI: a role made there joins
// neon_superuser (create databases and roles, bypass row security). Its
// password is then set through Neon's API (reset-password): Neon refuses a
// pre-hashed SCRAM verifier, and a plain password in SQL text could land in
// a statement log.

export const APP_ROLE = "app"

export function ident(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) {
    throw new Error(`not a plain SQL name: ${JSON.stringify(name)}`)
  }
  return `"${name}"`
}

export function appRoleSql(opts: {
  database: string
  owner: string
}): string[] {
  const app = ident(APP_ROLE)
  const db = ident(opts.database)
  const owner = ident(opts.owner)
  const defaults = `ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} IN SCHEMA public GRANT`
  return [
    `CREATE ROLE ${app} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS`,
    `REVOKE ALL ON DATABASE ${db} FROM PUBLIC`,
    `GRANT CONNECT ON DATABASE ${db} TO ${app}`,
    "REVOKE CREATE ON SCHEMA public FROM PUBLIC",
    `GRANT USAGE ON SCHEMA public TO ${app}`,
    `${defaults} SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${app}`,
    `${defaults} USAGE, SELECT ON SEQUENCES TO ${app}`,
  ]
}
