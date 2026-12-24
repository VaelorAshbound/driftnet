// pnpm owner:create: makes the one account Driftnet has. It asks for the
// email and the password, shows a QR code for an authenticator app, checks
// the first code, and prints ten backup codes once. Run it in a normal
// terminal: nobody else sees what is typed there.
//
// By default on the dev branch in .env. MIGRATE_DATABASE_URL names another
// database, as for pnpm db:migrate: production, with the owner's yes, after
// its migrations (AGENTS.md, "Commands").
//
// BETTER_AUTH_SECRET encrypts the authenticator's key, so the account and the
// app that reads it need the same one. For dev it is the one in .env (made
// when missing). For production a new one goes straight from here into the
// Worker's secrets, never printed; with an owner there, it is never replaced.
//
// Exit: 0 made, 1 there is an owner already, 2 failed.
import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net"
import { createInterface } from "node:readline/promises"
import { Writable } from "node:stream"
import { pathToFileURL } from "node:url"
import { parseEnv } from "node:util"
import { drizzle } from "drizzle-orm/node-postgres"
import pg from "pg"
import { renderUnicodeCompact } from "uqr"
import { z } from "zod"
import { migrationTarget } from "./db-migrate.ts"
import {
  type Database,
  createOwner,
  hasOwner,
  newTotpSecret,
} from "./lib/owner.ts"
import { base32, isRightCode, setupUri } from "./lib/totp.ts"
import { describeError, mergeEnv } from "./neon-setup.ts"

type Terminal = {
  say: (line: string) => void
  ask: (question: string) => Promise<string>
  /** What is typed doesn't show. */
  askHidden: (question: string) => Promise<string>
}

const PASSWORD_MIN = 12
/** Better Auth's own limit. */
const PASSWORD_MAX = 128

async function askEmail({ say, ask }: Terminal): Promise<string> {
  for (;;) {
    // Better Auth looks an email up in lower case.
    const typed = (await ask("Email: ")).trim().toLowerCase()
    const email = z.email().safeParse(typed)
    if (email.success) return email.data
    say("That isn't an email address. Try again.")
  }
}

function lengthProblem({ length }: string): string | undefined {
  if (length < PASSWORD_MIN)
    return `That's shorter than ${PASSWORD_MIN} characters. Try again.`
  if (length > PASSWORD_MAX)
    return `That's longer than ${PASSWORD_MAX} characters. Try again.`
  return undefined
}

async function askPassword({ say, askHidden }: Terminal): Promise<string> {
  for (;;) {
    const password = await askHidden(
      `Password (${PASSWORD_MIN} characters or more, it doesn't show): `
    )
    const problem = lengthProblem(password)
    if (problem) say(problem)
    else if ((await askHidden("The same password again: ")) === password)
      return password
    else say("Those two weren't the same. Try again.")
  }
}

/** Light squares are drawn, dark ones are the paper: both colours are set. */
export function qrLines(text: string): string[] {
  return renderUnicodeCompact(text, { border: 2 })
    .split("\n")
    .map((line) => `\u001B[38;5;231;48;5;16m${line}\u001B[0m`)
}

async function setUpAuthenticator(
  { say, ask }: Terminal,
  email: string
): Promise<string> {
  const secret = newTotpSecret()
  say("\nScan this with your authenticator app:\n")
  for (const line of qrLines(setupUri(secret, email))) say(line)
  say(`\nOr type this key into the app: ${base32(secret)}\n`)
  while (!isRightCode(secret, await ask("The 6 digits it shows: "), Date.now()))
    say("That doesn't match. Wait for the next code and try again.")
  return secret
}

/** False, with nothing asked or changed, when there is an owner already. */
export async function ownerCreate(
  db: Database,
  terminal: Terminal,
  getAuthSecret: () => Promise<string>
): Promise<boolean> {
  const { say } = terminal
  const isTaken = async () => {
    const taken = await hasOwner(db)
    if (taken) say("This database already has an owner. Nothing changed.")
    return taken
  }
  if (await isTaken()) return false
  const email = await askEmail(terminal)
  const password = await askPassword(terminal)
  const totpSecret = await setUpAuthenticator(terminal, email)
  // Again: typing took a while, and from here on the old secret is gone.
  if (await isTaken()) return false
  const authSecret = await getAuthSecret()
  const codes = await createOwner(db, {
    email,
    password,
    totpSecret,
    authSecret,
  })
  say("\nDone. Your backup codes, for when you don't have your phone.")
  say("Each works once. Save them now: they are never shown again.\n")
  for (const code of codes) say(`  ${code}`)
  return true
}

/** A new secret makes an authenticator set up with the old one unreadable, so
 *  a database that isn't the live app's must not get this far. */
export async function isForTheLiveApp({
  say,
  ask,
}: Pick<Terminal, "say" | "ask">): Promise<boolean> {
  say("This also gives the live app a new BETTER_AUTH_SECRET.")
  say("Right only when the database above is the live app's.")
  return (await ask('Type "live" to go on: ')).trim() === "live"
}

const newAuthSecret = () => randomBytes(32).toString("base64url")

/** The dev one lives in .env, which nobody else can read. */
async function devAuthSecret(): Promise<string> {
  const env = readFileSync(".env", "utf8")
  const existing = parseEnv(env)["BETTER_AUTH_SECRET"]
  if (existing) return existing
  const secret = newAuthSecret()
  writeFileSync(".env", mergeEnv(env, { BETTER_AUTH_SECRET: secret }))
  chmodSync(".env", 0o600)
  return secret
}

async function liveAuthSecret(): Promise<string> {
  const secret = newAuthSecret()
  execFileSync(
    "pnpm",
    ["exec", "void", "secret", "put", "BETTER_AUTH_SECRET"],
    {
      input: secret,
      stdio: ["pipe", "inherit", "inherit"],
      timeout: 120_000,
    }
  )
  return secret
}

/** The real terminal. */
function openTerminal(): Terminal & { close: () => void } {
  let showing = true
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (showing) process.stdout.write(chunk)
      done()
    },
  })
  const reader = createInterface({
    input: process.stdin,
    output,
    terminal: true,
    // Or the up arrow would show the password at the next question.
    historySize: 0,
  })
  reader.on("SIGINT", () => {
    console.log("\nStopped.")
    process.exit(2)
  })
  return {
    say: (line) => console.log(line),
    ask: (question) => reader.question(question),
    askHidden: async (question) => {
      process.stdout.write(question)
      showing = false
      const answer = await reader.question("")
      showing = true
      process.stdout.write("\n")
      return answer
    },
    close: () => reader.close(),
  }
}

async function main(): Promise<number> {
  if (!process.stdin.isTTY) {
    console.error(
      "owner-create: run it in a normal terminal, where you can type"
    )
    return 2
  }
  const envFile = existsSync(".env") ? readFileSync(".env", "utf8") : ""
  const target = migrationTarget(process.env, envFile)
  if (!target) {
    console.error(
      "owner-create: MIGRATE_DATABASE_URL is empty, or .env has no DATABASE_URL_OWNER"
    )
    return 2
  }
  // Neon is far away (gotchas, "Node gives each resolved address 250 ms").
  setDefaultAutoSelectFamilyAttemptTimeout(2500)
  const pool = new pg.Pool({
    connectionString: target.url,
    connectionTimeoutMillis: 20_000,
  })
  // A database that sleeps drops idle connections while the owner types.
  pool.on("error", () => undefined)
  const terminal = openTerminal()
  try {
    console.log(`The owner of ${target.name}\n`)
    const live = process.env["MIGRATE_DATABASE_URL"] !== undefined
    if (live && !(await isForTheLiveApp(terminal))) {
      console.log("Stopped. Nothing changed.")
      return 2
    }
    const made = await ownerCreate(
      drizzle(pool),
      terminal,
      live ? liveAuthSecret : devAuthSecret
    )
    return made ? 0 : 1
  } catch (error) {
    // Drizzle's own message quotes the values it was writing.
    const cause = error instanceof Error ? (error.cause ?? error) : error
    console.error(`owner-create: ${describeError(cause)}`)
    return 2
  } finally {
    terminal.close()
    await pool.end().catch(() => undefined)
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = await main()
}
