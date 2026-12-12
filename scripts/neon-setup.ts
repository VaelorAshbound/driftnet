// One-time setup of the app's database (DN-5): the Neon project, its main
// and dev branches, the limited `app` role, and the Hyperdrive the Worker
// reaches main through. Run with --plan to see everything it would do, then
// with --apply. It prints names and ids only: passwords go straight into
// Postgres (as SCRAM verifiers), Hyperdrive and the local .env.
//
//   node scripts/neon-setup.ts --plan
//   node scripts/neon-setup.ts --apply
//
// Needs the `neon` and `cf` CLIs logged in. Stops before creating anything if
// a Neon project or a Hyperdrive with these names already exists.

import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import pg from "pg"
import { APP_ROLE, appRoleSql, setPasswordSql } from "./lib/db-roles.ts"
import { scramVerifier } from "./lib/scram.ts"

export const SETUP = {
  project: "driftnet",
  region: "aws-us-east-1",
  pgVersion: 18,
  computeUnits: "0.25-1",
  database: "driftnet",
  owner: "driftnet_owner",
  main: "main",
  dev: "dev",
  hyperdrive: "driftnet",
} as const

const ENV_FILE = ".env"

export function planLines(): string[] {
  const sql = appRoleSql({
    database: SETUP.database,
    owner: SETUP.owner,
    verifier: "SCRAM-SHA-256$0:x$x:x",
  }).map((line) =>
    line.replace(/PASSWORD '[^']*'/, "PASSWORD '<SCRAM verifier>'")
  )
  return [
    `Neon project ${SETUP.project}: ${SETUP.region}, Postgres ${SETUP.pgVersion}, ${SETUP.computeUnits} CU, sleeps after 5 idle minutes`,
    `  database ${SETUP.database}, owner role ${SETUP.owner} (migrations only)`,
    `  branch ${SETUP.main}: production`,
    `  branch ${SETUP.dev}: local development, made from ${SETUP.main} after the role exists,`,
    `    then new passwords for ${SETUP.owner} and ${APP_ROLE} (a branch copies its parent's)`,
    `SQL on ${SETUP.main}, as ${SETUP.owner}, in one transaction:`,
    ...sql.map((line) => `  ${line}`),
    `Hyperdrive ${SETUP.hyperdrive}: ${SETUP.main}'s direct endpoint as ${APP_ROLE}, TLS require (certificate checked against WebPKI), caching off`,
    `${ENV_FILE} (local only, mode 600): DATABASE_URL (${SETUP.dev}, ${APP_ROLE}), DATABASE_URL_OWNER (${SETUP.dev}, ${SETUP.owner})`,
    "Printed: names and ids only. No password is printed or written to the repo.",
  ]
}

export function pgUrl(opts: {
  user: string
  password: string
  host: string
  database: string
}): string {
  const password = encodeURIComponent(opts.password)
  return `postgresql://${opts.user}:${password}@${opts.host}/${opts.database}?sslmode=verify-full`
}

export function mergeEnv(
  existing: string,
  updates: Record<string, string>
): string {
  const lines = existing === "" ? [] : existing.replace(/\n$/, "").split("\n")
  for (const [key, value] of Object.entries(updates)) {
    if (/[\r\n]/.test(value)) throw new Error(`${key} must be one line`)
    const index = lines.findIndex((line) => line.startsWith(`${key}=`))
    if (index === -1) lines.push(`${key}=${value}`)
    else lines[index] = `${key}=${value}`
  }
  return `${lines.join("\n")}\n`
}

export function hyperdriveBody(opts: { host: string; password: string }) {
  return {
    name: SETUP.hyperdrive,
    origin: {
      scheme: "postgres",
      host: opts.host,
      port: 5432,
      database: SETUP.database,
      user: APP_ROLE,
      password: opts.password,
    },
    caching: { disabled: true },
  }
}

export function parseCfJson(output: string): unknown {
  const json = output
    .split("\n")
    .filter((line) => !line.startsWith("result_info:"))
    .join("\n")
  return JSON.parse(json)
}

export function redact(text: string, secrets: string[]): string {
  let out = text
  for (const secret of secrets.filter((s) => s.length > 0)) {
    for (const form of [secret, encodeURIComponent(secret)]) {
      out = out.replaceAll(form, "[secret]")
    }
  }
  return out
}

// ---- apply: everything below talks to Neon and Cloudflare ----

const secrets: string[] = []
const created: string[] = []

function run(cmd: string, args: string[]): string {
  return execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })
}

const newPassword = () => {
  const password = randomBytes(32).toString("base64url")
  secrets.push(password)
  return password
}

function ownerUrl(projectId: string, branch: string): URL {
  const url = new URL(
    run("neon", [
      "connection-string",
      branch,
      "--project-id",
      projectId,
      "--role-name",
      SETUP.owner,
      "--database-name",
      SETUP.database,
    ]).trim()
  )
  secrets.push(decodeURIComponent(url.password))
  return url
}

async function withOwner(url: URL, statements: string[]) {
  const client = new pg.Client({
    connectionString: pgUrl({
      user: SETUP.owner,
      password: decodeURIComponent(url.password),
      host: url.hostname,
      database: SETUP.database,
    }),
  })
  await client.connect()
  try {
    await client.query("BEGIN")
    for (const statement of statements) await client.query(statement)
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    await client.end()
  }
}

function assertNothingExists() {
  const projects = JSON.parse(
    run("neon", ["projects", "list", "-o", "json", "--no-secrets"])
  ) as { name: string }[]
  if (projects.some((p) => p.name === SETUP.project)) {
    throw new Error(`a Neon project named ${SETUP.project} already exists`)
  }
  const configs = parseCfJson(run("cf", ["hyperdrive", "list"])) as {
    name: string
  }[]
  if (configs.some((c) => c.name === SETUP.hyperdrive)) {
    throw new Error(`a Hyperdrive named ${SETUP.hyperdrive} already exists`)
  }
}

async function apply() {
  assertNothingExists()

  const project = JSON.parse(
    run("neon", [
      "projects",
      "create",
      "--name",
      SETUP.project,
      "--region-id",
      SETUP.region,
      "--pg-version",
      String(SETUP.pgVersion),
      "--database",
      SETUP.database,
      "--role",
      SETUP.owner,
      "--cu",
      SETUP.computeUnits,
      "--no-secrets",
      "-o",
      "json",
    ])
  ) as { project: { id: string } }
  const projectId = project.project.id
  created.push(`Neon project ${projectId} (neon projects delete ${projectId})`)
  console.log(`created Neon project ${SETUP.project}: ${projectId}`)

  const mainOwner = ownerUrl(projectId, SETUP.main)
  const mainApp = newPassword()
  await withOwner(
    mainOwner,
    appRoleSql({
      database: SETUP.database,
      owner: SETUP.owner,
      verifier: scramVerifier(mainApp),
    })
  )
  console.log(`created role ${APP_ROLE} and its grants on ${SETUP.main}`)

  const branch = JSON.parse(
    run("neon", [
      "branches",
      "create",
      "--project-id",
      projectId,
      "--name",
      SETUP.dev,
      "--parent",
      SETUP.main,
      "--no-secrets",
      "-o",
      "json",
    ])
  ) as { branch: { id: string } }
  console.log(`created branch ${SETUP.dev}: ${branch.branch.id}`)

  run("neon", [
    "roles",
    "reset-password",
    SETUP.owner,
    "--project-id",
    projectId,
    "--branch",
    SETUP.dev,
  ])
  const devOwner = ownerUrl(projectId, SETUP.dev)
  const devApp = newPassword()
  await withOwner(devOwner, [setPasswordSql(APP_ROLE, scramVerifier(devApp))])
  console.log(
    `new passwords on ${SETUP.dev} for ${SETUP.owner} and ${APP_ROLE}`
  )

  const env = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : ""
  writeFileSync(
    ENV_FILE,
    mergeEnv(env, {
      DATABASE_URL: pgUrl({
        user: APP_ROLE,
        password: devApp,
        host: devOwner.hostname,
        database: SETUP.database,
      }),
      DATABASE_URL_OWNER: pgUrl({
        user: SETUP.owner,
        password: decodeURIComponent(devOwner.password),
        host: devOwner.hostname,
        database: SETUP.database,
      }),
    }),
    { mode: 0o600 }
  )
  chmodSync(ENV_FILE, 0o600)
  console.log(`wrote DATABASE_URL and DATABASE_URL_OWNER to ${ENV_FILE}`)

  const hyperdrive = parseCfJson(
    run("cf", [
      "hyperdrive",
      "create",
      "--body",
      JSON.stringify(
        hyperdriveBody({ host: mainOwner.hostname, password: mainApp })
      ),
    ])
  ) as { id: string }
  created.push(
    `Hyperdrive ${hyperdrive.id} (cf hyperdrive delete ${hyperdrive.id})`
  )
  const check = parseCfJson(
    run("cf", ["hyperdrive", "get", hyperdrive.id])
  ) as {
    caching?: { disabled?: boolean }
    origin?: { user?: string }
  }
  if (check.caching?.disabled !== true || check.origin?.user !== APP_ROLE) {
    throw new Error(
      "Hyperdrive was created without caching off or as the wrong role"
    )
  }
  console.log(`created Hyperdrive ${SETUP.hyperdrive}: ${hyperdrive.id}`)
}

if (process.argv[1]?.endsWith("neon-setup.ts")) {
  const mode = process.argv[2]
  if (mode === "--plan") {
    console.log(planLines().join("\n"))
  } else if (mode === "--apply") {
    apply().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`neon-setup failed: ${redact(message, secrets)}`)
      if (created.length > 0) {
        console.error(`created before the failure:\n  ${created.join("\n  ")}`)
      }
      process.exit(1)
    })
  } else {
    console.error("usage: node scripts/neon-setup.ts --plan | --apply")
    process.exit(2)
  }
}
