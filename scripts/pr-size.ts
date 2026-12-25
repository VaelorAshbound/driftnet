// PR size: changed lines (added + removed) from the merge base, lockfiles and
// database snapshots not counted. Warn at 300, fail at 1000 (CONSTRAINTS.md,
// owner's numbers).
// Usage: node scripts/pr-size.ts [--base <ref>]
// Exit: 0 ok or warning, 1 too large, 2 could not run.
import { pathToFileURL } from "node:url"
import { GuardCannotRun, baseRef, git, mergeBaseWith } from "./lib/diff.ts"

export const WARN_AT = 300
export const FAIL_AT = 1000

const LOCKFILES =
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|bun\.lockb?)$/
/** Drizzle writes one for each migration, with the whole schema in it. */
const SNAPSHOTS = /^db\/migrations\/meta\/[^/]+_snapshot\.json$/

/** Sums `git diff --numstat` lines; binary files ("-"), lockfiles and database
 *  snapshots skipped. */
export function countChangedLines(numstat: string): number {
  let total = 0
  for (const row of numstat.split("\n")) {
    const [add, del, ...rest] = row.split("\t")
    const file = rest.join("\t")
    if (!file || add === "-" || del === "-") continue
    if (LOCKFILES.test(file) || SNAPSHOTS.test(file)) continue
    total += Number(add) + Number(del)
  }
  return total
}

export function verdict(lines: number): "ok" | "warn" | "fail" {
  if (lines >= FAIL_AT) return "fail"
  if (lines >= WARN_AT) return "warn"
  return "ok"
}

function main(): number {
  try {
    const base = baseRef(process.argv)
    const mergeBase = mergeBaseWith(base)
    const tracked = git(["diff", "--numstat", mergeBase, "--"])
    const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"])
      .split("\0")
      .filter(Boolean)
      .map((file) =>
        git(["diff", "--no-index", "--numstat", "/dev/null", file], true)
      )
      .join("\n")
    const lines = countChangedLines(`${tracked}\n${untracked}`)
    const result = verdict(lines)
    const message = `pr-size: ${lines} changed lines against ${base} (warn at ${WARN_AT}, fail at ${FAIL_AT}; lockfiles and database snapshots not counted)`
    if (result === "fail") {
      console.error(`${message}. Split the change.`)
      return 1
    }
    if (result === "warn") {
      // GitHub shows this as an annotation on the run.
      console.log(
        process.env["GITHUB_ACTIONS"]
          ? `::warning::${message}`
          : `${message}. Consider splitting.`
      )
      return 0
    }
    console.log(message)
    return 0
  } catch (error) {
    if (error instanceof GuardCannotRun) {
      console.error(`pr-size: cannot run: ${error.message}`)
      return 2
    }
    throw error
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = main()
}
