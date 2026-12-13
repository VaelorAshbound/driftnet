// Lighthouse CI (CONSTRAINTS.md, Lighthouse row): Lighthouse's default
// mobile profile (Moto G Power, simulated slow 4G), three runs, scored on
// the most representative run. Against the built Worker in workerd by
// default (`pnpm lighthouse`, part of check:full); against another origin
// with LIGHTHOUSE_URL (`pnpm lighthouse:live` after each deploy).
// scripts/lighthouse-preflight.ts runs first: a busy port or a redirecting
// URL would get the wrong page scored.
const { chromium } = require("@playwright/test")

const PORT = 4320
const live = process.env.LIGHTHOUSE_URL

const atLeast = (minScore) => [
  "error",
  { minScore, aggregationMethod: "median-run" },
]

module.exports = {
  ci: {
    collect: {
      url: [live || `http://localhost:${PORT}/`],
      ...(live
        ? {}
        : {
            startServerCommand: `vp preview --port ${PORT} --strictPort`,
            // The "Local: http://localhost:4320/" line vp preview prints once ready.
            startServerReadyPattern: "Local:\\s+http",
            startServerReadyTimeout: 60_000,
          }),
      numberOfRuns: 3,
      // The Chromium build the e2e suite already installs.
      chromePath: chromium.executablePath(),
      // GitHub's Ubuntu runner blocks the user namespaces Chrome's sandbox
      // needs (AppArmor), so Chrome stops with "No usable sandbox". There
      // only, and only for our own build, it runs without one, as Playwright
      // starts Chromium by default. Anywhere else (a shell with CI=1, the
      // live run against the public site) the sandbox stays on.
      ...(process.env.GITHUB_ACTIONS === "true" && !live
        ? { settings: { chromeFlags: "--no-sandbox" } }
        : {}),
    },
    assert: {
      assertions: {
        "categories:performance": atLeast(0.95),
        "categories:accessibility": atLeast(1),
        "categories:best-practices": atLeast(1),
      },
    },
    // Full reports stay in .lighthouseci/ (git-ignored); the console shows
    // which category failed.
    upload: { target: "filesystem", outputDir: ".lighthouseci/reports" },
  },
}
