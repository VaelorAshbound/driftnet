// The built Worker for the end-to-end tests and Lighthouse, with a database
// of its own (ADR 0007): empty but for a made-up owner, who can sign in.
// Usage: node scripts/e2e-server.ts <port> [a session's file]
// Leaves in .e2e/ (git-ignored) for the tests: owner.json, the owner's
// password and authenticator key; browser.json, a browser they are already
// signed in on. Lighthouse needs that before the server is there, so it
// brings its own (lib/test-session.ts).
import { spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import { once } from "node:events"
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { parseEnv } from "node:util"
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import { TEST_SECRET_KEY } from "../src/lib/turnstile.ts"
import { APP_ROLE, appGrantsSql } from "./lib/db-roles.ts"
import { applyMigrations, readMigrations } from "./lib/migrations.ts"
import { createOwner, newTotpSecret } from "./lib/owner.ts"
import { openPort } from "./lib/postgres-port.ts"
import {
  addSession,
  browserState,
  newTestSession,
  readTestSession,
} from "./lib/test-session.ts"

const [port = "4318", sessionFile] = process.argv.slice(2)

/** Without a .env (in CI) it makes one, of names only. */
function nameInEnvFile(names: string[]) {
  if (!existsSync(".env")) {
    const lines = names.map((name) => `${name}=\n`)
    writeFileSync(".env", `# Made by scripts/e2e-server.ts\n${lines.join("")}`)
    return
  }
  const named = parseEnv(readFileSync(".env", "utf8"))
  const missing = names.filter((name) => !(name in named))
  if (missing.length > 0)
    throw new Error(`.env has no ${missing.join(", ")}: see env.ts`)
}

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
const session = sessionFile ? readTestSession(sessionFile) : newTestSession()
const { authSecret } = session
const owner = {
  email: "owner@example.com",
  password: random(),
  totpSecret: newTotpSecret(),
}
const db = drizzle({ client: postgres })
const backupCodes = await createOwner(db, { ...owner, authSecret })
await addSession(db, session)
// From here on with the app's own limited rights, as in production.
await postgres.exec(`set role "${APP_ROLE}"`)
const { url } = await openPort(postgres)

mkdirSync(".e2e", { recursive: true })
// The codes the last owner used (e2e/support/owner.ts).
rmSync(".e2e/codes", { recursive: true, force: true })
const leave = (name: string, what: object) =>
  writeFileSync(`.e2e/${name}.json`, JSON.stringify(what), { mode: 0o600 })
leave("owner", { ...owner, backupCodes })
leave("browser", browserState(session))

// Void hands the Worker the keys .env names; a value from here wins over the
// one there, so a test never reaches the dev branch.
const settings = {
  BETTER_AUTH_SECRET: authSecret,
  DATABASE_URL: url,
  TURNSTILE_SECRET_KEY: TEST_SECRET_KEY,
}
nameInEnvFile(Object.keys(settings))

const worker = spawn("vp", ["preview", "--port", port, "--strictPort"], {
  stdio: "inherit",
  env: { ...process.env, ...settings },
})
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => worker.kill(signal))
const [code] = (await once(worker, "exit")) as [number | null]
process.exit(code ?? 0)
