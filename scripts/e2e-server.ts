// The built Worker for the end-to-end tests and Lighthouse, with a database
// of its own (ADR 0007): empty but for a made-up owner, who can sign in.
// Usage: node scripts/e2e-server.ts <port> [a session's file]
//   [a second port: the same app with a page of leads, compressed as the live
//   site is]
// Leaves in .e2e/ (git-ignored), or in the folder E2E_DIR names, for the
// tests: mails/, every mail the app sent (scripts/lib/mail-catcher.ts),
// owner.json, the owner's
// password and authenticator key; browser.json, a browser they are already
// signed in on. Lighthouse needs that before the server is there, so it
// brings its own (lib/test-session.ts). E2E_FAILED_RUN: with a job's run that
// failed (e2e/jobs.spec.ts).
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
import { addFailedRun } from "./lib/test-runs.ts"
import { serveCompressed } from "./lib/compressed.ts"
import { catchMail } from "./lib/mail-catcher.ts"
import { openPort } from "./lib/postgres-port.ts"
import { addLeads } from "./lib/test-leads.ts"
import {
  addSession,
  browserState,
  newTestSession,
  readTestSession,
} from "./lib/test-session.ts"

const [port = "4318", sessionFile, compressedPort] = process.argv.slice(2)
const folder = process.env["E2E_DIR"] ?? ".e2e"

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

const session = sessionFile ? readTestSession(sessionFile) : newTestSession()
const { authSecret } = session
const owner = {
  email: "owner@example.com",
  password: randomBytes(32).toString("base64url"),
  totpSecret: newTotpSecret(),
}
const db = drizzle({ client: postgres })
const backupCodes = await createOwner(db, { ...owner, authSecret })
await addSession(db, session)
if (process.env["E2E_FAILED_RUN"]) await addFailedRun(db)
if (compressedPort) await addLeads(db)
// From here on with the app's own limited rights, as in production.
await postgres.exec(`set role "${APP_ROLE}"`)
const { url } = await openPort(postgres)

mkdirSync(folder, { recursive: true })
// The codes the last owner used (e2e/support/owner.ts).
rmSync(`${folder}/codes`, { recursive: true, force: true })
const leave = (name: string, what: object) =>
  writeFileSync(`${folder}/${name}.json`, JSON.stringify(what), { mode: 0o600 })
leave("owner", { ...owner, backupCodes })
leave("browser", browserState(session))

// Void hands the Worker the keys .env names; a value from here wins over the
// one there, so a test never reaches the dev branch.
const settings = {
  BETTER_AUTH_SECRET: authSecret,
  DATABASE_URL: url,
  TURNSTILE_SECRET_KEY: TEST_SECRET_KEY,
  RESEND_API_KEY: "made-up",
  LEAD_HASH_KEY: "made-up",
  MAIL_FROM: "Driftnet <driftnet@example.com>",
  RESEND_URL: await catchMail(`${folder}/mails`),
}
nameInEnvFile(Object.keys(settings))

// One in a folder of its own runs beside the tests' first one on purpose
// (e2e/support/own-app.ts): Vite wants to hear that.
const beside = process.env["E2E_DIR"] ? ["--bypass-lock"] : []
const command = ["preview", "--port", port, "--strictPort", ...beside]
const worker = spawn("vp", command, {
  stdio: "inherit",
  // No debugger. Two servers that start at the same moment both find its port
  // free, and the slower one ends with EADDRINUSE.
  env: { ...process.env, ...settings, VOID_INSPECTOR_PORT: "false" },
})
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => worker.kill(signal))
if (compressedPort) await serveCompressed(Number(compressedPort), Number(port))
const [code] = (await once(worker, "exit")) as [number | null]
process.exit(code ?? 0)
