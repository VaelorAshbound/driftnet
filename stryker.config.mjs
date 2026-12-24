// Mutation testing (CONSTRAINTS.md, "Assertion quality"): only on the code
// where a weak test costs money or safety. scripts/mutation.ts runs it in CI
// when a changed file matches CRITICAL; the score must be at least 70%.
export const CRITICAL = [
  "src/modules/foundation/ai-spend/**/*.ts",
  "src/modules/foundation/api/access.ts",
  "src/modules/foundation/auth/**/*.ts",
  "src/modules/foundation/idempotency/**/*.ts",
  "src/modules/outreach/send/**/*.ts",
  "src/modules/pipeline/money/**/*.ts",
  "src/server/auth.ts",
]

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  vitest: { configFile: "vite.config.ts" },
  mutate: [...CRITICAL, "!**/*.test.ts"],
  coverageAnalysis: "perTest",
  // Every run in a process leaves a test Postgres behind in its memory
  // (test/support/database.ts). A process for each core, never restarted,
  // took all 16 GB of a laptop. GitHub's machine has four cores and nothing
  // else to do: with two, sign-in took longer than the job may (DN-17).
  concurrency: process.env["CI"] ? 4 : 2,
  maxTestRunnerReuse: 6,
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
    "coverage",
    "dist",
    "private",
  ],
  cleanTempDir: "always",
}
