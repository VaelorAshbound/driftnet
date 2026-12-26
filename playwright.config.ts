import { defineConfig, devices } from "@playwright/test"
import { xiaomi17Ultra } from "./e2e/devices"

// End-to-end tests run against the built Worker in workerd (`vp preview`),
// the same runtime as production, with a database of its own (ADR 0007). The server's console goes to
// .e2e/server.log so tests can check what it logged (e2e/support/server-log.ts).
const PORT = 4318

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: process.env.CI
    ? [["github"], ["list"], ["./e2e/support/worker-errors.ts"]]
    : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    // Signed in from the start (scripts/e2e-server.ts leaves it). Tests about
    // signing in start with SIGNED_OUT instead.
    storageState: ".e2e/browser.json",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // The owner's phone (DN-7): Chromium with its measured screen.
    {
      name: "xiaomi-17-ultra",
      use: { ...devices["Desktop Chrome"], ...xiaomi17Ultra },
      // Checks of the API, of the built files, the install checks (their own
      // browser), those with an app of their own and the speed of a return visit (its own phone)
      // need no screen of this project: the desktop one runs them.
      testIgnore:
        /(account|auth|built-worker|install|jobs|leads-speed|notifications|settings)\.spec\.ts/,
    },
  ],
  webServer: {
    command: `mkdir -p .e2e && node scripts/e2e-server.ts ${PORT} > .e2e/server.log 2>&1`,
    // Ready = the Worker answers. (/api/health would do too since DN-6: it
    // no longer touches the database; /api/health/db does.)
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
