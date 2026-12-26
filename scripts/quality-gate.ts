// Severity gate for scanner reports (CONSTRAINTS.md): Semgrep and osv-scanner
// can exit 0 with findings, or 1 with only low ones. This reads the JSON and
// blocks at "high" and above. Adapted from the constraint-driven-development
// skill's quality-gate.mjs; osv-scanner added.
// Usage: node scripts/quality-gate.ts semgrep <report.json> <files>
//        node scripts/quality-gate.ts osv <report.json>
// <files>: the code files it has to have read, one in a line.
// Exit: 0 below threshold, 1 blocking findings, 2 unusable report.
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

export type GateResult = { total: number; blocking: string[] }

class UnusableReport extends Error {}

type SemgrepReport = {
  results?: {
    check_id?: string
    path?: string
    extra?: { severity?: string }
  }[]
  errors?: unknown[]
  paths?: { scanned?: unknown[] }
}

const MOST_NAMED = 5

/** `files`: what it has to have read. Semgrep skips without a word what an
 *  ignore list names, and what is too large; that is no clean scan (DN-84). */
export function gateSemgrep(
  report: SemgrepReport,
  files?: readonly string[]
): GateResult {
  const { results, errors, paths } = report
  if (!Array.isArray(results) || !Array.isArray(errors) || errors.length > 0)
    throw new UnusableReport("incomplete Semgrep scan")
  if (!Array.isArray(paths?.scanned) || paths.scanned.length === 0)
    throw new UnusableReport("Semgrep scanned no files")
  if (files?.length === 0) throw new UnusableReport("no list of files")
  const read = new Set(paths.scanned)
  const skipped = (files ?? []).filter((file) => !read.has(file))
  if (skipped.length > 0) {
    const named = skipped.slice(0, MOST_NAMED).join(", ")
    const more = skipped.length > MOST_NAMED ? " and more" : ""
    throw new UnusableReport(
      `Semgrep didn't read ${skipped.length} files: ${named}${more}`
    )
  }
  const allowed = [
    "INFO",
    "WARNING",
    "ERROR",
    "LOW",
    "MEDIUM",
    "HIGH",
    "CRITICAL",
  ]
  const blocking = ["ERROR", "HIGH", "CRITICAL"]
  const out: string[] = []
  for (const r of results) {
    const level = r.extra?.severity ?? ""
    if (!allowed.includes(level))
      throw new UnusableReport(`unknown severity ${level}`)
    if (blocking.includes(level))
      out.push(`${level} ${r.check_id ?? "?"} ${r.path ?? "?"}`)
  }
  return { total: results.length, blocking: out }
}

type OsvReport = {
  results?: {
    packages?: {
      package?: { name?: string; version?: string }
      groups?: { ids?: string[]; max_severity?: string }[]
    }[]
  }[]
}

/** High = CVSS 7.0 or more. A vulnerability with no score blocks (fail closed). */
export function gateOsv(report: OsvReport): GateResult {
  if (!Array.isArray(report.results))
    throw new UnusableReport("no results array")
  let total = 0
  const out: string[] = []
  for (const result of report.results)
    for (const pkg of result.packages ?? [])
      for (const group of pkg.groups ?? []) {
        total += 1
        const score = Number.parseFloat(group.max_severity ?? "")
        if (!(score < 7)) {
          const label = Number.isNaN(score) ? "unscored" : `CVSS ${score}`
          out.push(
            `${label} ${(group.ids ?? []).join(",")} ${pkg.package?.name ?? "?"}@${pkg.package?.version ?? "?"}`
          )
        }
      }
  return { total, blocking: out }
}

const linesOf = (file: string) =>
  readFileSync(file, "utf8").split("\n").filter(Boolean)

function main(): number {
  const [tool, file, list, ...extra] = process.argv.slice(2)
  const isAsked = tool === "semgrep" ? list : tool === "osv" && !list
  if (!file || !isAsked || extra.length) {
    console.error(
      "quality-gate: usage: node scripts/quality-gate.ts <semgrep|osv> <report.json> [files, for semgrep]"
    )
    return 2
  }
  try {
    const report: unknown = JSON.parse(readFileSync(file, "utf8"))
    const result =
      tool === "semgrep"
        ? gateSemgrep(report as SemgrepReport, linesOf(list ?? ""))
        : gateOsv(report as OsvReport)
    console.log(
      `${tool}: ${result.total} findings, ${result.blocking.length} blocking (high or above)`
    )
    for (const b of result.blocking) console.error(`  ${b}`)
    return result.blocking.length ? 1 : 0
  } catch (error) {
    const why = error instanceof Error ? error.message : "unreadable"
    console.error(
      `quality-gate: unusable ${tool} report (${why}); check the scanner output`
    )
    return 2
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = main()
}
