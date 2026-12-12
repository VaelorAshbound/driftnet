import { defineConfig, devices } from "@playwright/test"

// End-to-end tests run against the built Worker in workerd (`vp preview`),
// the same runtime as production. The server's console goes to
// .e2e/server.log so tests can check what it logged (e2e/support/server-log.ts).
const PORT = 4318

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `mkdir -p .e2e && vp preview --port ${PORT} --strictPort > .e2e/server.log 2>&1`,
    // Ready = the Worker answers. Not /api/health: that also needs the
    // database, and CI has none until DN-5 PR 3 (it answers 503 there).
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
