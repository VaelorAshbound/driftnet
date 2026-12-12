// Coverage gate (CONSTRAINTS.md): changed source lines must be at least 90%
// covered, and whole-project line coverage must not fall below the value
// recorded in CONSTRAINTS.md (0.5 point tolerance). Reads the lcov file the
// test run already wrote: the suite never runs twice.
// Usage: node scripts/changed-coverage.ts [--base <ref>] [--lcov coverage/lcov.info]
// Exit: 0 pass, 1 below a bar, 2 could not run (no lcov, no base).
import { existsSync, readFileSync } from "node:fs"
import { relative, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import {
  GuardCannotRun,
  baseRef,
  mergeBaseWith,
  parseDiff,
  workingDiff,
} from "./lib/diff.ts"

export const CHANGED_MIN = 90
export const RATCHET_TOLERANCE = 0.5

/** file → (line → hit count), for every instrumented line. */
export type Lcov = Map<string, Map<number, number>>

export function parseLcov(text: string, root: string): Lcov {
  const out: Lcov = new Map()
  let current: Map<number, number> | null = null
  for (const raw of text.split("\n")) {
    const line = raw.trim()
    if (line.startsWith("SF:")) {
      const file = relative(root, resolve(root, line.slice(3)))
      current = new Map()
      out.set(file, current)
    } else if (line.startsWith("DA:") && current) {
      const [n, hits] = line.slice(3).split(",")
      current.set(Number(n), Number(hits))
    } else if (line === "end_of_record") {
      current = null
    }
  }
  return out
}

export function changedLineCoverage(
  lcov: Lcov,
  added: readonly { file: string; line: number }[]
): { covered: number; total: number; uncovered: string[] } {
  let covered = 0
  let total = 0
  const uncovered: string[] = []
  for (const { file, line } of added) {
    const hits = lcov.get(file)?.get(line)
    if (hits === undefined) continue // not instrumented: types, blanks
    total += 1
    if (hits > 0) covered += 1
    else uncovered.push(`${file}:${line}`)
  }
  return { covered, total, uncovered }
}

/**
 * Source files the coverage run must know about, so an untested file can't
 * hide. Same list as test.coverage in vite.config.ts: route files and the two
 * entry files are wiring that Playwright covers (DN-14).
 */
export const isCoveredSource = (f: string) =>
  /^src\/.*\.(ts|tsx)$/.test(f) &&
  !/\.(test|spec)\.tsx?$/.test(f) &&
  !f.endsWith(".d.ts") &&
  !/^src\/(routeTree\.gen\.ts|router\.tsx|server\.ts|routes\/)/.test(f)

export function projectCoverage(lcov: Lcov): number {
  let hit = 0
  let all = 0
  for (const lines of lcov.values())
    for (const hits of lines.values()) {
      all += 1
      if (hits > 0) hit += 1
    }
  return all === 0 ? 100 : (hit / all) * 100
}

/** Reads "| Project line coverage | 97.1% | must not fall |" from CONSTRAINTS.md. */
export function recordedProjectCoverage(constraints: string): number | null {
  const m = /^\|\s*Project line coverage\s*\|\s*([\d.]+)%/m.exec(constraints)
  return m ? Number(m[1]) : null
}

function main(): number {
  try {
    const base = baseRef(process.argv)
    const mergeBase = mergeBaseWith(base)
    const i = process.argv.indexOf("--lcov")
    const lcovPath =
      i !== -1 ? (process.argv[i + 1] ?? "") : "coverage/lcov.info"
    if (!existsSync(lcovPath))
      throw new GuardCannotRun(
        `${lcovPath} missing: run vp test run --coverage first`
      )
    const lcov = parseLcov(readFileSync(lcovPath, "utf8"), process.cwd())
    const added = parseDiff(workingDiff(mergeBase)).added.filter((l) =>
      isCoveredSource(l.file)
    )
    const missing = [...new Set(added.map((l) => l.file))].filter(
      (f) => !lcov.has(f)
    )
    let failed = false
    if (missing.length) {
      console.error(
        `coverage: changed files the coverage run never saw: ${missing.join(", ")}`
      )
      failed = true
    }
    const { covered, total, uncovered } = changedLineCoverage(lcov, added)
    const pct = total === 0 ? 100 : (covered / total) * 100
    console.log(
      `coverage: changed lines ${covered}/${total} = ${pct.toFixed(1)}% (at least ${CHANGED_MIN}%)`
    )
    if (pct < CHANGED_MIN) {
      console.error(
        `coverage: uncovered changed lines:\n  ${uncovered.join("\n  ")}`
      )
      failed = true
    }
    const project = projectCoverage(lcov)
    const recorded = recordedProjectCoverage(
      readFileSync("CONSTRAINTS.md", "utf8")
    )
    if (recorded === null)
      throw new GuardCannotRun(
        "CONSTRAINTS.md has no 'Project line coverage' row"
      )
    console.log(
      `coverage: project ${project.toFixed(1)}% (recorded ${recorded}%, must not fall)`
    )
    if (project < recorded - RATCHET_TOLERANCE) failed = true
    else if (project > recorded + RATCHET_TOLERANCE)
      console.log(
        `coverage: project coverage rose: raise the recorded value to ${project.toFixed(1)}% in CONSTRAINTS.md`
      )
    return failed ? 1 : 0
  } catch (error) {
    if (error instanceof GuardCannotRun) {
      console.error(`coverage: cannot run: ${error.message}`)
      return 2
    }
    throw error
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = main()
}
