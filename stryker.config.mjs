// Mutation testing (CONSTRAINTS.md, "Assertion quality"): only on the code
// where a weak test costs money or safety. scripts/mutation.sh runs it in CI
// when a changed file matches CRITICAL; the score must be at least 70%.
export const CRITICAL = [
  "src/modules/foundation/ai-spend/**/*.ts",
  "src/modules/foundation/idempotency/**/*.ts",
  "src/modules/outreach/send/**/*.ts",
  "src/modules/pipeline/money/**/*.ts",
]

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
export default {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  vitest: { configFile: "vite.config.ts" },
  mutate: [...CRITICAL, "!**/*.test.ts"],
  coverageAnalysis: "perTest",
  reporters: ["clear-text", "progress"],
  thresholds: { high: 85, low: 70, break: 70 },
  tempDirName: ".stryker-tmp",
  cleanTempDir: "always",
}
