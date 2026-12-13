import { defineConfig, devices } from "@playwright/test"

// End-to-end tests run against the built Worker in workerd (`vp preview`),
// the same runtime as production. The server's console goes to
// .e2e/server.log so tests can check what it logged (e2e/support/server-log.ts).
const PORT = 4318
// Another origin to test instead, with no local server: `pnpm a11y:live`
// sets it to run the axe spec against production after a deploy.
const REMOTE = process.env.E2E_BASE_URL

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: REMOTE ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: REMOTE
    ? undefined
    : {
        command: `mkdir -p .e2e && vp preview --port ${PORT} --strictPort > .e2e/server.log 2>&1`,
        // Ready = the Worker answers. (/api/health would do too since DN-6: it
        // no longer touches the database; /api/health/db does.)
        url: `http://localhost:${PORT}/`,
        reuseExistingServer: false,
        timeout: 60_000,
      },
})
