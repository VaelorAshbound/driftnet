// pnpm db:migrate: runs the files in db/migrations a database hasn't had
// yet, as the owner role: the dev branch (DATABASE_URL_OWNER in .env), or
// the one MIGRATE_DATABASE_URL names. For production that is part of a
// deploy, with the owner's yes (AGENTS.md, "Database code"). Prints names
// and the host, never a URL. Exit: 0 done, 2 failed.
import { existsSync, readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { parseEnv } from "node:util"
import { migrate } from "./lib/migrate.ts"
import { describeError } from "./neon-setup.ts"

type Target = { url: string; name: string }

/** Only .env's own DATABASE_URL_OWNER counts: a shell can hold
 *  production's (gotchas, "DB tests hit production"). */
export function migrationTarget(
  env: NodeJS.ProcessEnv,
  envFile: string
): Target | undefined {
  const named = env["MIGRATE_DATABASE_URL"]
  const [url, from] =
    named === undefined
      ? [parseEnv(envFile)["DATABASE_URL_OWNER"], "the dev branch from .env"]
      : [named, "MIGRATE_DATABASE_URL"]
  if (!url) return undefined
  const host = URL.parse(url)?.hostname || "not a valid URL"
  return { url, name: `${from} (${host})` }
}

async function main(): Promise<number> {
  const envFile = existsSync(".env") ? readFileSync(".env", "utf8") : ""
  const target = migrationTarget(process.env, envFile)
  if (!target) {
    console.error(
      "db-migrate: MIGRATE_DATABASE_URL is empty, or .env has no DATABASE_URL_OWNER"
    )
    return 2
  }
  try {
    const names = await migrate(target.url)
    for (const name of names) console.log(`db-migrate: ran ${name}`)
    console.log(`db-migrate: ${target.name} is up to date`)
    return 0
  } catch (error) {
    console.error(`db-migrate: ${target.name}: ${describeError(error)}`)
    return 2
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = await main()
}
