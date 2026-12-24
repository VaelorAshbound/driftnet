import { defineConfig, devices } from "@playwright/test"
import { xiaomi17Ultra } from "./e2e/devices"

// End-to-end tests run against the built Worker in workerd (`vp preview`),
// the same runtime as production. The server's console goes to
// .e2e/server.log so tests can check what it logged (e2e/support/server-log.ts).
const PORT = 4318

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  // All of the machine's processors in CI, not half of them (DN-48).
  ...(process.env.CI && { workers: "100%" }),
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // The owner's phone (DN-7): Chromium with its measured screen.
    {
      name: "xiaomi-17-ultra",
      use: { ...devices["Desktop Chrome"], ...xiaomi17Ultra },
      // Checks of the built files and the install checks (their own
      // browser) need no screen: the desktop project runs them.
      testIgnore: /(built-worker|install)\.spec\.ts/,
    },
  ],
  webServer: {
    command: `mkdir -p .e2e && vp preview --port ${PORT} --strictPort > .e2e/server.log 2>&1`,
    // Ready = the Worker answers. (/api/health would do too since DN-6: it
    // no longer touches the database; /api/health/db does.)
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
