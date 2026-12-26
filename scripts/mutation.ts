// Mutation gate (CONSTRAINTS.md, "Assertion quality"): runs Stryker on the
// changed files that match CRITICAL in stryker.config.mjs. Nothing changed
// there: nothing to run. Stryker itself fails below a score of 70.
// CI runs it in parts side by side, each with some of the files and the same
// 70%: --shard=2/3 is the second of three. Files under OWN_TESTS get a run of
// their own, with the tests of their folder.
// Usage: node scripts/mutation.ts [--base <ref>] [--shard=<part>/<of>]
// Exit: Stryker's code, or 0 when no critical file changed, 2 cannot run.
import { spawnSync } from "node:child_process"
import { existsSync, statSync } from "node:fs"
import { dirname, matchesGlob } from "node:path"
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

/** Which part to run: --shard=<part>/<of>, or everything. */
export function partFrom(argv: readonly string[]) {
  const shard = argv.find((arg) => arg.startsWith("--shard="))
  if (shard === undefined) return { part: 1, of: 1 }
  const [, part = 0, of = 0] =
    /^--shard=(\d+)\/(\d+)$/.exec(shard)?.map(Number) ?? []
  if (part < 1 || part > of) {
    throw new GuardCannotRun(`${shard}: want --shard=<part>/<of>, as 2/3`)
  }
  return { part, of }
}

/** The files of one part. The biggest first, each to the part with the least
 *  so far: size is close enough to how many mutants a file gets. */
export function inPart(
  files: readonly { path: string; size: number }[],
  { part, of }: { part: number; of: number }
): string[] {
  const parts = Array.from({ length: of }, () => ({
    size: 0,
    paths: [] as string[],
  }))
  const biggestFirst = files.toSorted(
    (a, b) => b.size - a.size || (a.path < b.path ? -1 : 1)
  )
  for (const { path, size } of biggestFirst) {
    const lightest = parts.reduce((a, b) => (b.size < a.size ? b : a))
    lightest.size += size
    lightest.paths.push(path)
  }
  return parts[part - 1]?.paths ?? []
}

/** One run of Stryker. `tests`: only these may notice a mistake. */
export type Run = { files: string[]; tests?: string }

/** The runs of one part: `own` files each folder by itself, with the tests
 *  beside them, and all others together, with every related test. */
export function runsOf(
  files: readonly string[],
  own: readonly string[]
): Run[] {
  const isOwn = (file: string) => own.some((glob) => matchesGlob(file, glob))
  const others = files.filter((file) => !isOwn(file))
  const folders = new Set(files.filter(isOwn).map((file) => dirname(file)))
  return [
    ...(others.length > 0 ? [{ files: others }] : []),
    ...Array.from(folders, (folder) => ({
      files: files.filter((file) => isOwn(file) && dirname(file) === folder),
      tests: `${folder}/*.test.ts`,
    })),
  ]
}

/** The worst of them; null is a run that was killed or never started. */
export const exitOf = (statuses: readonly (number | null)[]): number =>
  Math.max(...statuses.map((status) => status ?? 2))

function stryker({ files, tests }: Run): number | null {
  const args = ["exec", "stryker", "run", "--mutate", files.join(",")]
  // Read by vitest.mutation.config.ts. Empty: every related test.
  const env = { ...process.env, MUTATION_TESTS: tests ?? "" }
  return spawnSync("pnpm", args, { stdio: "inherit", env }).status
}

async function main(): Promise<number> {
  try {
    const shard = partFrom(process.argv)
    const mergeBase = mergeBaseWith(baseRef(process.argv))
    const changed = [
      ...git(["diff", "--name-only", "-z", mergeBase, "--"]).split("\0"),
      ...git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0"),
    ].filter((f) => f && existsSync(f))
    const config = (await import(pathToFileURL("stryker.config.mjs").href)) as {
      CRITICAL: string[]
      OWN_TESTS: string[]
    }
    const all = criticalFiles(changed, config.CRITICAL)
    if (all.length === 0) {
      console.log("mutation: no money-or-safety file changed; nothing to run")
      return 0
    }
    const files = inPart(
      all.map((path) => ({ path, size: statSync(path).size })),
      shard
    )
    const name = `mutation, part ${shard.part} of ${shard.of}`
    if (files.length === 0) {
      console.log(`${name}: the other parts have all ${all.length} files`)
      return 0
    }
    console.log(`${name}: ${files.join(", ")}`)
    // All of them, also after a no: one look at CI shows everything.
    return exitOf(runsOf(files, config.OWN_TESTS).map(stryker))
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
