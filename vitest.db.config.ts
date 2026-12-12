import { defineConfig } from "vite-plus"
import base from "./vite.config.ts"

// pnpm test:db (DN-5): test/db/ against the dev branch as the app role.
// DATABASE_URL comes from the environment (CI) or .env (local), loaded
// here, before Vitest starts its workers. A cold Neon compute takes seconds
// to wake: test/db/setup.ts wakes it first, and timeouts are 10 s.
if (!process.env.DATABASE_URL) process.loadEnvFile(".env")

export default defineConfig({
  ...base,
  test: {
    include: ["test/db/**/*.test.ts"],
    globalSetup: ["test/db/setup.ts"],
    testTimeout: 10_000,
    hookTimeout: 10_000,
  },
})
