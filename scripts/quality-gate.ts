// Severity gate for scanner reports (CONSTRAINTS.md): Semgrep and osv-scanner
// can exit 0 with findings, or 1 with only low ones. This reads the JSON and
// blocks at "high" and above. Adapted from the constraint-driven-development
// skill's quality-gate.mjs; osv-scanner added.
// Usage: node scripts/quality-gate.ts semgrep <report.json> <folder>…
//        node scripts/quality-gate.ts osv <report.json>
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

/** `folders`: what it was told to read. One that gave no file was skipped, as
 *  `test` was by Semgrep's built-in ignore list (DN-84). */
export function gateSemgrep(
  report: SemgrepReport,
  folders: readonly string[] = []
): GateResult {
  const { results, errors, paths } = report
  if (!Array.isArray(results) || !Array.isArray(errors) || errors.length > 0)
    throw new UnusableReport("incomplete Semgrep scan")
  if (!Array.isArray(paths?.scanned) || paths.scanned.length === 0)
    throw new UnusableReport("Semgrep scanned no files")
  const scanned = paths.scanned.map(String)
  for (const folder of folders)
    if (!scanned.some((path) => path.startsWith(`${folder}/`)))
      throw new UnusableReport(`Semgrep scanned no files in ${folder}`)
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

function main(): number {
  const [tool, file, ...folders] = process.argv.slice(2)
  const isAsked =
    tool === "semgrep" ? folders.length > 0 : tool === "osv" && !folders.length
  if (!file || !isAsked) {
    console.error(
      "quality-gate: usage: node scripts/quality-gate.ts <semgrep|osv> <report.json> [folders, for semgrep]"
    )
    return 2
  }
  try {
    const report: unknown = JSON.parse(readFileSync(file, "utf8"))
    const result =
      tool === "semgrep"
        ? gateSemgrep(report as SemgrepReport, folders)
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
