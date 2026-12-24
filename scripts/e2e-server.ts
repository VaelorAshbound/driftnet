// The built Worker for the end-to-end tests and Lighthouse, with a database
// of its own (ADR 0007): empty but for a made-up owner, who can sign in.
// Usage: node scripts/e2e-server.ts <port>
// Leaves the owner's password and authenticator key in .e2e/owner.json
// (git-ignored) for the tests.
import { spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdirSync, writeFileSync } from "node:fs"
import { once } from "node:events"
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { TEST_SECRET_KEY } from "../src/lib/turnstile.ts"
import { APP_ROLE, appGrantsSql } from "./lib/db-roles.ts"
import { applyMigrations, readMigrations } from "./lib/migrations.ts"
import { createOwner, newTotpSecret } from "./lib/owner.ts"
import { openPort } from "./lib/postgres-port.ts"

const [port = "4318"] = process.argv.slice(2)

const postgres = await PGlite.create()
await postgres.exec(`create role "${APP_ROLE}"`)
for (const sql of appGrantsSql({ database: "postgres", owner: "postgres" }))
  await postgres.exec(sql)
await applyMigrations(
  {
    query: async (sql, values) =>
      values
        ? postgres.query(sql, values)
        : ((await postgres.exec(sql)).at(-1) ?? { rows: [] }),
  },
  readMigrations()
)

const random = () => randomBytes(32).toString("base64url")
const authSecret = random()
const owner = {
  email: "owner@example.com",
  password: random(),
  totpSecret: newTotpSecret(),
}
const backupCodes = await createOwner(drizzle({ client: postgres }), {
  ...owner,
  authSecret,
})
// From here on with the app's own limited rights, as in production.
await postgres.exec(`set role "${APP_ROLE}"`)
const { url } = await openPort(postgres)

mkdirSync(".e2e", { recursive: true })
writeFileSync(".e2e/owner.json", JSON.stringify({ ...owner, backupCodes }), {
  mode: 0o600,
})

const worker = spawn("vp", ["preview", "--port", port, "--strictPort"], {
  stdio: "inherit",
  env: {
    ...process.env,
    BETTER_AUTH_SECRET: authSecret,
    TURNSTILE_SECRET_KEY: TEST_SECRET_KEY,
    // Both win over .env, so a test never reaches the dev branch. void/db
    // takes the first; without a .env (in CI) Void passes on the second only.
    DATABASE_URL: url,
    CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: url,
  },
})
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => worker.kill(signal))
const [code] = (await once(worker, "exit")) as [number | null]
process.exit(code ?? 0)
