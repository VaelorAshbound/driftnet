import { existsSync, readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { defineConfig } from "vite-plus"
import base from "./vite.config.ts"

// pnpm test:db (DN-5): test/db/ against the dev branch as the app role.
// The URL is TEST_DATABASE_URL (CI sets it) or DATABASE_URL from .env,
// never a DATABASE_URL in the shell: a deploy shell can hold production's
// (gotchas, "DB tests hit production"). Only that one key is read, so the
// owner URL in .env never reaches the tests. Set here, before Vitest starts
// its workers. A cold Neon compute takes seconds to wake: test/db/setup.ts
// wakes it first, and a test has 10 s. A setup has 60: it makes its leads on a
// branch that other CI runs use too, and one took longer than 10 (DN-102).
if (!process.env.TEST_DATABASE_URL && existsSync(".env")) {
  const local = parseEnv(readFileSync(".env", "utf8"))["DATABASE_URL"]
  if (local) process.env.TEST_DATABASE_URL = local
}

export default defineConfig({
  ...base,
  test: {
    include: ["test/db/**/*.test.ts"],
    globalSetup: ["test/db/setup.ts"],
    testTimeout: 10_000,
    hookTimeout: 60_000,
  },
})
