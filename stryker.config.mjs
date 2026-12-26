// Mutation testing (CONSTRAINTS.md, "Assertion quality"): only on the code
// where a weak test costs money or safety. scripts/mutation.ts runs it in CI
// when a changed file matches CRITICAL; the score must be at least 70%.
export const CRITICAL = [
  "src/modules/foundation/ai-spend/**/*.ts",
  "src/modules/foundation/api/access.ts",
  "src/modules/foundation/auth/**/*.ts",
  "src/modules/foundation/idempotency/**/*.ts",
  "src/modules/leads/forget/**/*.ts",
  "src/modules/leads/identity/**/*.ts",
  "src/modules/leads/join/**/*.ts",
  "src/modules/leads/same/**/*.ts",
  "src/modules/leads/status/**/*.ts",
  "src/modules/outreach/send/**/*.ts",
  "src/modules/pipeline/money/**/*.ts",
  "src/server/auth*.ts",
]

// Of those, what only the tests beside it may vouch for: fewer can notice a
// mistake, so this asks more of them. All of Leads, with its databases, is
// related to this code: 692 tests, two minutes before the first mistake is
// tried, and again for each one that is made while a file loads (the entries
// of a list). That is more than the job's ten minutes (DN-87).
export const OWN_TESTS = [
  "src/modules/leads/forget/**/*.ts",
  "src/modules/leads/identity/**/*.ts",
  "src/modules/leads/join/**/*.ts",
]

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  // Each test file in a process of its own ("forks"), not a thread: a thread
  // leaves its test Postgres (test/support/database.ts, 240 MB) behind in
  // memory. Three such files, and GitHub's machine ran out of it (DN-17).
  vitest: { configFile: "vitest.mutation.config.ts", pool: "forks" },
  mutate: [...CRITICAL, "!**/*.test.ts"],
  coverageAnalysis: "perTest",
  // A process for each core: GitHub's machine has four and nothing else to
  // do; with two, sign-in took longer than the job may (DN-17).
  concurrency: process.env["CI"] ? 4 : 2,
  reporters: ["clear-text", "progress"],
  thresholds: { high: 85, low: 70, break: 70 },
  tempDirName: ".stryker-tmp",
  // Not copied beside the code: what a run doesn't need, and shouldn't hold.
  ignorePatterns: [
    ".claude",
    ".cloudflare",
    ".e2e",
    ".env",
    ".void/preview-*",
    ".vitest",
    "coverage",
    "dist",
    "private",
  ],
  cleanTempDir: "always",
}
