import { readFileSync } from "node:fs"
import { expect, test } from "vite-plus/test"

// DN-38: CI runs `pnpm check:full` in parts, side by side. These keep a
// check from falling out of CI unnoticed.
const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
// Without its comments: a step that is commented out runs nothing.
const workflow = read(".github/workflows/ci.yml").replace(/^ *#.*\n/gm, "")
const { scripts } = JSON.parse(read("package.json")) as {
  scripts: Record<string, string>
}
/** Each job's name and its text. */
const jobs = new Map(
  workflow
    .slice(workflow.indexOf("\njobs:\n") + 7)
    .split(/^(?= {2}[\w-]+:$)/m)
    .map((text) => [/^ {2}([\w-]+):/.exec(text)?.[1] ?? "", text] as const)
)
/** Jobs of their own, never part of check:full. */
const APART = ["constraints", "zizmor", "db", "db-cleanup"]
const parts = [...jobs.keys()].filter((name) => name && !APART.includes(name))

/** What a script runs in the end, through the scripts it calls. */
const commandsOf = (script: string): string[] =>
  (scripts[script] ?? "").split(" && ").flatMap((command) => {
    const called = command.replace(/^pnpm -s /, "")
    return called in scripts ? commandsOf(called) : [command]
  })

test("check:full still runs every check of CONSTRAINTS.md", () => {
  expect(commandsOf("check:full")).toEqual([
    "vp check --deny-warnings",
    "depcruise src test scripts --config .dependency-cruiser.cjs --output-type err",
    "gitleaks git --pre-commit --staged --redact --no-banner --log-level warn .",
    "gitleaks git --pre-commit --redact --no-banner --log-level warn .",
    "node scripts/floor-guard.ts",
    "vp test run --coverage",
    "node scripts/changed-coverage.ts",
    "node scripts/pr-size.ts",
    "vp build",
    "size-limit",
    "scripts/security.sh",
    "node scripts/mutation.ts",
    "vp test run --config vitest.browser.config.ts",
    "vp build",
    "playwright test",
    "node scripts/lighthouse-preflight.ts",
    "lhci autorun --config=lighthouserc.cjs",
    "node scripts/lighthouse-scored.ts",
  ])
})

test("every part of check:full has a job that runs it", () => {
  const commands = scripts["check:full"]?.split(" && ") ?? []
  expect(commands).toHaveLength(5)
  for (const command of commands) {
    const script = command.replace("pnpm -s ", "")
    const run = new RegExp(`run: pnpm ${script}( --shard="\\$SHARD")?$`, "m")
    const running = parts.filter((name) => run.test(jobs.get(name) ?? ""))
    expect({ script, jobs: running.length }).toEqual({ script, jobs: 1 })
  }
})

test("the shards of a job add up to all of its tests", () => {
  const sharded = parts.filter((name) => jobs.get(name)?.includes("--shard"))
  expect(sharded).toEqual(["mutation", "browser", "e2e"])
  for (const name of sharded) {
    const job = jobs.get(name) ?? ""
    // Nothing else in the matrix: job-total counts every combination.
    const list = /^ {6}matrix:\n {8}shard: \[(.+)\]\n {4}\w/m.exec(job)?.[1]
    const shards = list?.split(", ").map(Number) ?? []
    expect(shards.length).toBeGreaterThan(1)
    expect(shards).toEqual(shards.map((_, i) => i + 1))
    expect(job).toContain(
      "\n          SHARD: ${{ matrix.shard }}/${{ strategy.job-total }}\n"
    )
  }
})

// Parts that compare with different commits split different lists, and a file
// can fall between them. A pull request's first parent never moves in a run;
// its base branch does.
test("every part of the mutation test compares with the same commit", () => {
  expect(jobs.get("mutation")).toContain(
    "\n          CONSTRAINTS_BASE: ${{ github.event_name == 'pull_request' && 'HEAD^1' || github.event.before }}\n"
  )
})

test("the check a merge needs waits for all of them, and always runs", () => {
  // Word for word: a skipped or softened gate lets every merge through.
  expect(jobs.get("constraints")?.trim()).toBe(
    `
  constraints:
    name: constraints
    if: always()
    needs: [${parts.join(", ")}]
    runs-on: ubuntu-24.04
    timeout-minutes: 1
    steps:
      - name: Every part of check:full passed
        env:
          PARTS: \${{ toJSON(needs) }}
        run: |
          jq -r 'to_entries[] | "\\(.key): \\(.value.result)"' <<< "$PARTS"
          jq -e 'length > 0 and all(.[]; .result == "success")' <<< "$PARTS"
`.trim()
  )
})

test("no part is conditional or allowed to fail", () => {
  const loose = parts.filter((name) =>
    /^ +(- )?(if|continue-on-error):/m.test(jobs.get(name) ?? "")
  )
  expect(loose).toEqual([])
})

// DN-83: a merge needs `db` too, and GitHub counts a skipped job as passed.
test("the database tests are skipped only where there are no secrets", () => {
  // Word for word, as above.
  expect(jobs.get("db")?.split("    steps:\n")[0]?.trim()).toBe(
    `
  db:
    name: db
    if: >-
      (github.event_name == 'push' ||
      github.event.pull_request.head.repo.full_name == github.repository) &&
      github.actor != 'dependabot[bot]'
    runs-on: ubuntu-24.04
    timeout-minutes: 10
    outputs:
      branch-id: \${{ steps.branch.outputs.branch-id }}
    environment:
      name: neon-ci
      deployment: false
`.trim()
  )
})

test("the database tests can't fail unnoticed", () => {
  const db = jobs.get("db") ?? ""
  // A step before it that fails softly leaves it without a database, and
  // test/db/setup.ts throws.
  expect(db.slice(db.lastIndexOf("      - ")).trim()).toBe(
    `
      - name: DB tests (pnpm test:db)
        env:
          TEST_DATABASE_URL: \${{ steps.branch.outputs.database-url }}
        run: pnpm test:db
`.trim()
  )
  expect(scripts["test:db"]).toBe(
    "NODE_OPTIONS=--network-family-autoselection-attempt-timeout=2500 vp test run --config vitest.db.config.ts"
  )
  expect(read("vitest.db.config.ts")).toContain(
    `
  test: {
    include: ["test/db/**/*.test.ts"],
    globalSetup: ["test/db/setup.ts"],
    testTimeout: 10_000,
    hookTimeout: 10_000,
  },
`
  )
  // A shell for every step could swallow what it says.
  expect(workflow).not.toMatch(/^ *["']?defaults["']? *:/m)
})
