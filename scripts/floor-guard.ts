// Floor guard: diff-scoped enforcement of the floor in CONSTRAINTS.md,
// adapted from the constraint-driven-development skill's reference.
// Usage: node scripts/floor-guard.ts [--base <ref>]
// Exit: 0 clean, 1 floor violation (block), 2 the guard could not run.
import { existsSync, readFileSync } from "node:fs"
import { matchesGlob } from "node:path"
import { pathToFileURL } from "node:url"
import {
  GuardCannotRun,
  baseRef,
  fileAt,
  mergeBaseWith,
  parseDiff,
  workingDiff,
  type DiffLine,
  type ParsedDiff,
} from "./lib/diff.ts"

export type Finding = { rule: string; file: string; text: string }

// This file and its test name every pattern on purpose; the generated route
// tree (TanStack Router) carries its generator's own suppressions.
const EXEMPT = new Set([
  "scripts/floor-guard.ts",
  "scripts/floor-guard.test.ts",
  "src/routeTree.gen.ts",
])
const isCode = (f: string) => /\.[cm]?[jt]sx?$/.test(f) && !EXEMPT.has(f)
const isTest = (f: string) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f)
const isConstraints = (f: string) => /(^|\/)CONSTRAINTS\.md$/.test(f)

// 1. A silenced checker.
const SUPPRESSIONS =
  /@ts-ignore|@ts-nocheck|@ts-expect-error|eslint-disable|oxlint-disable|biome-ignore|istanbul ignore|[cv]8 ignore|nosemgrep|gitleaks:allow|Stryker disable/
// 4. Unfinished work.
const STUBS =
  /throw new \w*Error\([^)]*[Nn]ot [Ii]mplemented|catch\s*(\(\s*\w*\s*\))?\s*\{\s*\}|\bTODO\b|\bFIXME\b/
// 2. A test made easier.
const SKIPS = /\.(skip|todo|only)\b|\bx(it|describe|test)\(/

const ruleKey = (t: string): string | null => {
  const s = t.trim()
  if (s.startsWith("|")) {
    const cell = s
      .split("|")
      .map((c) => c.trim())
      .find(Boolean)
    return cell && !/^-+$/.test(cell) ? cell : null
  }
  if (/^[-*] /.test(s)) return s.slice(2).split(":")[0]?.trim() ?? null
  return null
}
const isException = (t: string) => /^\| *[WE]\d+ *\|/.test(t.trim())

const MIN_BEFORE =
  /(>=|>|≥|at least|minimum|\bmin\b|no less than|not fall|not drop)\s*$/
const MAX_BEFORE =
  /(<=|<|≤|at most|maximum|\bmax\b|no more than|under|below|not grow|not exceed|warn at|fail at)\s*$/
const MIN_AFTER =
  /^\s*\S*\s*(?:\|\s*)?(or more|or higher|must not fall|must not drop)/
const MAX_AFTER =
  /^\s*\S*\s*(?:\|\s*)?(or less|or lower|must not grow|must not exceed)/

/** What a rule says, apart from its numbers: those are thresholds. "20.000"
 *  reads as 20 there, so it counts as words. How far a line is indented counts
 *  too: by four spaces it is no table row any more. */
const wordsOf = (t: string) =>
  t
    .replace(/\d+\.\d{3}(?!\d)/g, "dotted #")
    .replace(/\d+(?:[.,]\d+)?/g, "#")
    .replace(/(?<=\S)\s+/g, " ")
    .trimEnd()
/** Neither words nor a rule: an empty line, or the line under a table's head. */
const isBlank = (t: string) => /^[|\s:-]*$/.test(t)

type Threshold = { n: number; dir: "min" | "max" | null }
const thresholds = (t: string): Threshold[] => {
  const out: Threshold[] = []
  const re = /\d+(?:[.,]\d+)?/g
  for (let m = re.exec(t); m; m = re.exec(t)) {
    const before = t.slice(Math.max(0, m.index - 24), m.index).toLowerCase()
    const after = t
      .slice(m.index + m[0].length, m.index + m[0].length + 40)
      .toLowerCase()
    const dir =
      MIN_BEFORE.test(before) || MIN_AFTER.test(after)
        ? "min"
        : MAX_BEFORE.test(before) || MAX_AFTER.test(after)
          ? "max"
          : null
    out.push({ n: Number(m[0].replace(",", "")), dir })
  }
  return out
}

const MEASURED_HEADING = /^## Measured only\b/
// ATX (`#` to `######`) and setext (`===` / `---` underline) headings.
const HEADING = /^ {0,3}(#{1,6}(\s|$)|=+\s*$|-+\s*$)/
const isAttributes = (f: string) => /(^|\/)\.gitattributes$/.test(f)

/** The `## ` section each line sits in, indexed by 1-based line number. */
function sectionsOf(text: string): string[] {
  const out = [""]
  let current = ""
  for (const line of text.split("\n")) {
    if (line.startsWith("## ")) current = line.trim()
    out.push(current)
  }
  return out
}

/**
 * 1-based line numbers inside CONSTRAINTS.md's "Measured only" section (after
 * its heading, up to the next `## `). Those rows record values, not rules
 * (owner, 2026-12-12), so changing them is not a threshold change.
 */
export function measuredLines(text: string): Set<number> {
  const out = new Set<number>()
  let inside = false
  text.split("\n").forEach((line, i) => {
    if (line.startsWith("## ")) inside = MEASURED_HEADING.test(line)
    else if (inside) out.add(i + 1)
  })
  return out
}

export type ConstraintsTexts = { before: string; after: string }

export function findFloorViolations(
  diff: ParsedDiff,
  constraints: ConstraintsTexts = { before: "", after: "" }
): Finding[] {
  const findings: Finding[] = []
  const flag = (rule: string, file: string, text: string) =>
    findings.push({ rule, file, text: text.trim().slice(0, 120) })

  for (const { file, text } of diff.added) {
    if (isCode(file)) {
      if (SUPPRESSIONS.test(text)) flag("silenced-checker", file, text)
      if (STUBS.test(text)) flag("unfinished-work", file, text)
      if (isTest(file) && SKIPS.test(text)) flag("test-made-easier", file, text)
    }
    if (isConstraints(file) && isException(text))
      flag("new-exception", file, text)
  }

  for (const f of diff.deleted)
    if (isTest(f)) flag("test-deleted", f, "file deleted")
  for (const { file, text } of diff.removed) {
    if (
      isTest(file) &&
      !EXEMPT.has(file) &&
      !diff.deleted.includes(file) &&
      /\b(expect|assert)\b/.test(text)
    ) {
      flag("assertion-removed", file, text)
    }
  }

  // Changes that can hide other changes: lines git didn't show, attributes
  // that change how git shows them, and headings that move rows between
  // sections (Measured only rows aren't rules).
  for (const f of diff.binary)
    if (isCode(f) || isConstraints(f)) flag("binary-diff", f, "shown as binary")
  for (const l of [...diff.added, ...diff.removed]) {
    if (isAttributes(l.file)) flag("attributes-changed", l.file, l.text)
    if (isConstraints(l.file) && HEADING.test(l.text))
      flag("heading-changed", l.file, l.text)
  }

  // A rule in CONSTRAINTS.md weakened, reworded or removed. A tighter number
  // stays silent; words don't tell a machine which way they went, so every
  // change of them is the owner's (2026-12-25), a typo's too. So is a new
  // rule: "except in src/" can be one.
  // Rows in Measured only are values, not rules: a row leaving the rules for
  // that section still counts as a removed rule.
  const measuredBefore = measuredLines(constraints.before)
  const measuredAfter = measuredLines(constraints.after)
  const removedRules = diff.removed.filter(
    (l) =>
      isConstraints(l.file) &&
      ruleKey(l.text) !== null &&
      !measuredBefore.has(l.line)
  )
  const addedRules = diff.added.filter(
    (l) =>
      isConstraints(l.file) &&
      ruleKey(l.text) !== null &&
      !measuredAfter.has(l.line)
  )
  // Between the rules: the second line of one, or what the bar means.
  const isProse = ({ file, text }: DiffLine) =>
    isConstraints(file) &&
    ruleKey(text) === null &&
    !HEADING.test(text) &&
    !isBlank(text)
  for (const l of diff.removed)
    if (isProse(l) && !measuredBefore.has(l.line))
      flag("rule-reworded", l.file, l.text)
  for (const l of diff.added)
    if (isProse(l) && !measuredAfter.has(l.line))
      flag("rule-reworded", l.file, l.text)

  // A rule is matched within its own section, so a same-named decoy row
  // elsewhere can't stand in for it.
  const sectionsBefore = sectionsOf(constraints.before)
  const sectionsAfter = sectionsOf(constraints.after)
  const keyOf = (l: DiffLine, sections: string[]) =>
    `${sections[l.line] ?? ""}|${ruleKey(l.text) ?? ""}`
  const addedKeys = addedRules.map((a) => keyOf(a, sectionsAfter))
  for (const [i, key] of addedKeys.entries()) {
    const a = addedRules[i]
    if (a && addedKeys.indexOf(key) !== i && !isException(a.text))
      flag("duplicate-rule", a.file, a.text)
  }
  const removedKeys = new Set(removedRules.map((r) => keyOf(r, sectionsBefore)))
  for (const [i, key] of addedKeys.entries()) {
    const a = addedRules[i]
    if (a && !removedKeys.has(key) && !isException(a.text))
      flag("rule-added", a.file, a.text)
  }
  for (const r of removedRules) {
    const key = keyOf(r, sectionsBefore)
    const a = addedRules[addedKeys.indexOf(key)]
    if (!a) {
      if (!isException(r.text)) flag("rule-removed", r.file, r.text)
      continue
    }
    const before = thresholds(r.text)
    const after = thresholds(a.text)
    let verdict: string | null = null
    for (const dir of ["min", "max", null] as const) {
      const was = before.filter((x) => x.dir === dir)
      const now = after.filter((x) => x.dir === dir)
      was.forEach((b, i) => {
        if (verdict) return
        const n = now[i]
        if (!n) verdict = "threshold-removed"
        else if (n.n === b.n) return
        else if (dir === "min" ? n.n < b.n : dir === "max" ? n.n > b.n : true)
          verdict = dir ? "threshold-loosened" : "threshold-changed"
      })
    }
    if (!isException(a.text) && wordsOf(r.text) !== wordsOf(a.text))
      verdict ??= "rule-reworded"
    if (verdict) flag(verdict, r.file, `${r.text}  ->  ${a.text}`)
  }
  return findings
}

/** Changes to CONSTRAINTS.md itself: the owner approves these, not a row. */
const CONSTRAINTS_RULES = new Set([
  "new-exception",
  "rule-removed",
  "threshold-loosened",
  "threshold-removed",
  "threshold-changed",
  "rule-reworded",
  "rule-added",
  "heading-changed",
  "attributes-changed",
])

export type Exception = {
  id: string
  rule: string
  scope: string
  expires: string
}

/** Rows `| W1 | rule | path glob | why | owner | YYYY-MM-DD |` of CONSTRAINTS.md. */
export function readExceptions(constraints: string): Exception[] {
  const out: Exception[] = []
  for (const line of constraints.split("\n")) {
    if (!isException(line)) continue
    const cells = line.split("|").map((c) => c.trim().replaceAll("`", ""))
    const [, id = "", rule = "", scope = "", , , expires = ""] = cells
    if (/^\d{4}-\d{2}-\d{2}$/.test(expires))
      out.push({ id, rule, scope, expires })
  }
  return out
}

/**
 * Drops findings an active exception covers (same rule, file inside its
 * scope, not expired), and CONSTRAINTS.md changes the owner approved with
 * FLOOR_CHANGE_APPROVED=DN-<n>. Only the owner sets that variable.
 */
export function applyApprovals(
  findings: readonly Finding[],
  exceptions: readonly Exception[],
  today: string,
  approval: string | undefined
): { blocking: Finding[]; allowed: string[] } {
  const approved = /^DN-\d+$/.test(approval ?? "")
  const blocking: Finding[] = []
  const allowed: string[] = []
  for (const f of findings) {
    const exception = exceptions.find(
      (e) =>
        e.rule === f.rule && e.expires >= today && matchesGlob(f.file, e.scope)
    )
    if (exception) allowed.push(`${exception.id}: [${f.rule}] ${f.file}`)
    else if (approved && CONSTRAINTS_RULES.has(f.rule))
      allowed.push(`owner-approved ${approval ?? ""}: [${f.rule}] ${f.text}`)
    else blocking.push(f)
  }
  return { blocking, allowed }
}

function main(): number {
  try {
    const base = baseRef(process.argv)
    const mergeBase = mergeBaseWith(base)
    const constraints = existsSync("CONSTRAINTS.md")
      ? readFileSync("CONSTRAINTS.md", "utf8")
      : ""
    const before = fileAt(mergeBase, "CONSTRAINTS.md")
    const all = findFloorViolations(parseDiff(workingDiff(mergeBase)), {
      before,
      after: constraints,
    })
    const { blocking: findings, allowed } = applyApprovals(
      all,
      readExceptions(constraints),
      new Date().toISOString().slice(0, 10),
      process.env["FLOOR_CHANGE_APPROVED"]
    )
    for (const a of allowed) console.log(`floor-guard: allowed by ${a}`)
    if (findings.length === 0) {
      console.log(`floor-guard: clean (against ${base})`)
      return 0
    }
    console.error(`floor-guard: ${findings.length} floor violation(s):`)
    for (const f of findings)
      console.error(`  [${f.rule}] ${f.file}: ${f.text}`)
    console.error(
      "\nEach lowers the bar. Fix the code, or add a tracked exception to CONSTRAINTS.md (owner approval)."
    )
    return 1
  } catch (error) {
    if (error instanceof GuardCannotRun) {
      console.error(`floor-guard: cannot run: ${error.message}`)
      return 2
    }
    throw error
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = main()
}
