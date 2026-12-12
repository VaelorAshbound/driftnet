// Mutation gate (CONSTRAINTS.md, "Assertion quality"): runs Stryker on the
// changed files that match CRITICAL in stryker.config.mjs. Nothing changed
// there: nothing to run. Stryker itself fails below a score of 70.
// Usage: node scripts/mutation.ts [--base <ref>]
// Exit: Stryker's code, or 0 when no critical file changed, 2 cannot run.
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { matchesGlob } from "node:path"
import { pathToFileURL } from "node:url"
import { GuardCannotRun, baseRef, git, mergeBaseWith } from "./lib/diff.ts"

export function criticalFiles(
  changed: readonly string[],
  critical: readonly string[]
): string[] {
  return changed.filter(
    (f) =>
      !/\.(test|spec)\.tsx?$/.test(f) &&
      critical.some((glob) => matchesGlob(f, glob))
  )
}

async function main(): Promise<number> {
  try {
    const mergeBase = mergeBaseWith(baseRef(process.argv))
    const changed = [
      ...git(["diff", "--name-only", "-z", mergeBase, "--"]).split("\0"),
      ...git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0"),
    ].filter((f) => f && existsSync(f))
    const config = (await import(pathToFileURL("stryker.config.mjs").href)) as {
      CRITICAL: string[]
    }
    const files = criticalFiles(changed, config.CRITICAL)
    if (files.length === 0) {
      console.log("mutation: no money-or-safety file changed; nothing to run")
      return 0
    }
    console.log(`mutation: ${files.join(", ")}`)
    const run = spawnSync(
      "pnpm",
      ["exec", "stryker", "run", "--mutate", files.join(",")],
      { stdio: "inherit" }
    )
    return run.status ?? 2
  } catch (error) {
    if (error instanceof GuardCannotRun) {
      console.error(`mutation: cannot run: ${error.message}`)
      return 2
    }
    throw error
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = await main()
}
