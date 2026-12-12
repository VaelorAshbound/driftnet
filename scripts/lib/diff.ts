// Shared git plumbing for the constraint scripts (CONSTRAINTS.md). Every
// failure to read git is an error, never an empty (clean-looking) result.
import { execFileSync } from "node:child_process"

export class GuardCannotRun extends Error {}

export function git(args: readonly string[], allowDiffExit = false): string {
  try {
    return execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    })
  } catch (error) {
    // `git diff --no-index` exits 1 whenever the two sides differ: normal.
    const e = error as { status?: number; stdout?: unknown }
    if (allowDiffExit && e.status === 1 && typeof e.stdout === "string") {
      return e.stdout
    }
    throw new GuardCannotRun(`git ${args.join(" ")} failed`)
  }
}

/**
 * The ref to compare against: `--base <ref>`, else CONSTRAINTS_BASE (CI sets
 * it to the PR's base branch, so stacked PRs are measured against their
 * parent), else origin/main, else main.
 */
export function baseRef(
  argv: readonly string[],
  env: Record<string, string | undefined> = process.env
): string {
  const i = argv.indexOf("--base")
  if (i !== -1) {
    const ref = argv[i + 1]
    if (!ref) throw new GuardCannotRun("--base needs a ref")
    return ref
  }
  const fromEnv = env["CONSTRAINTS_BASE"]
  if (fromEnv) return fromEnv
  for (const ref of ["origin/main", "main"]) {
    try {
      git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])
      return ref
    } catch {
      // try the next one
    }
  }
  throw new GuardCannotRun("no origin/main or main to compare against")
}

/** A file's text at a commit (path from the repo root), or "" if absent. */
export function fileAt(ref: string, path: string): string {
  const listed = git([
    "ls-tree",
    "--full-tree",
    "--name-only",
    ref,
    path,
  ]).trim()
  return listed ? git(["show", `${ref}:${path}`]) : ""
}

/** Moves to the top of the work tree; returns the merge base with `base`. */
export function mergeBaseWith(base: string): string {
  process.chdir(git(["rev-parse", "--show-toplevel"]).trim())
  return git(["merge-base", base, "HEAD"]).trim()
}

/**
 * The unified diff (no context) from the merge base to the working tree,
 * plus every untracked, not-ignored file as an addition: `git diff` alone
 * misses new files and uncommitted work.
 */
/**
 * Every change as text lines: a PR controls .gitattributes, so `-diff`,
 * diff drivers, textconv and rename detection must not hide what changed.
 */
const DIFF_FLAGS = [
  "--unified=0",
  "--no-color",
  "--text",
  "--no-ext-diff",
  "--no-textconv",
  "--no-renames",
]

export function workingDiff(mergeBase: string): string {
  const tracked = git(["diff", ...DIFF_FLAGS, mergeBase, "--"])
  const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"])
    .split("\0")
    .filter(Boolean)
    .map((file) =>
      git(["diff", "--no-index", ...DIFF_FLAGS, "/dev/null", file], true)
    )
  return [tracked, ...untracked].join("\n")
}

export type DiffLine = { file: string; text: string; line: number }
export type ParsedDiff = {
  added: DiffLine[]
  removed: DiffLine[]
  deleted: string[]
  /** Files git showed as "Binary files … differ" instead of their lines. */
  binary: string[]
}

/**
 * Walks a unified diff. `---`/`+++` are headers only between a file's `diff`
 * line and its first hunk; inside a hunk every line is content.
 */
export function parseDiff(diff: string): ParsedDiff {
  const added: DiffLine[] = []
  const removed: DiffLine[] = []
  const deleted: string[] = []
  const binary: string[] = []
  const pathOf = (s: string) => s.replace(/^[ab]\//, "").replace(/\t.*$/, "")
  let file = ""
  let oldFile = ""
  let inHeader = false
  let newLine = 0
  let oldLine = 0
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff ")) {
      inHeader = true
      continue
    }
    if (line.startsWith("@@")) {
      inHeader = false
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
      oldLine = m ? Number(m[1]) : 0
      newLine = m ? Number(m[2]) : 0
      continue
    }
    if (inHeader) {
      const bin = /^Binary files (\S+) and (\S+) differ$/.exec(line)
      if (bin) {
        const next = pathOf(bin[2] ?? "")
        binary.push(next === "/dev/null" ? pathOf(bin[1] ?? "") : next)
      } else if (line.startsWith("--- ")) oldFile = pathOf(line.slice(4))
      else if (line.startsWith("+++ ")) {
        const next = pathOf(line.slice(4))
        file = next === "/dev/null" ? oldFile : next
        if (next === "/dev/null") deleted.push(file)
      }
      continue
    }
    if (line.startsWith("+")) {
      added.push({ file, text: line.slice(1), line: newLine })
      newLine += 1
    } else if (line.startsWith("-")) {
      removed.push({ file, text: line.slice(1), line: oldLine })
      oldLine += 1
    }
  }
  return { added, removed, deleted, binary }
}
