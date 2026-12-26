// Lighthouse CI (CONSTRAINTS.md, Lighthouse row): Lighthouse's default
// mobile profile (Moto G Power, simulated slow 4G), three runs, scored on
// the most representative run. Against the built Worker in workerd by
// default (`pnpm lighthouse`, part of check:full); against another origin
// with LIGHTHOUSE_URL (`pnpm lighthouse:live` after each deploy).
// scripts/lighthouse-preflight.ts runs first and lighthouse-scored.ts after:
// a busy port or a redirecting URL would get the wrong page scored.
const { existsSync } = require("node:fs")
const { chromium } = require("@playwright/test")

const PORT = 4320
// Compressed as the live site is: what a page with leads in it needs, which is
// long (DN-98, ADR 0017). The other two stay as they were, the harder way.
const COMPRESSED = 4329
// Our own build is scored as the owner sees it, signed in: the preflight
// leaves a session here for the server below to start with.
const SESSION = ".e2e/lighthouse.json"

function signedIn() {
  if (!existsSync(SESSION)) return {}
  const lib = require("./scripts/lib/test-session.ts")
  const { name, value } = lib.sessionCookie(lib.readTestSession(SESSION))
  return { extraHeaders: { Cookie: `${name}=${value}` } }
}
const live = process.env.LIGHTHOUSE_URL

const atLeast = (minScore) => [
  "error",
  { minScore, aggregationMethod: "median-run" },
]

module.exports = {
  ci: {
    collect: {
      url: live
        ? [live]
        : [
            `http://localhost:${PORT}/`,
            `http://localhost:${PORT}/sign-in`,
            `http://localhost:${COMPRESSED}/leads`,
          ],
      ...(live
        ? {}
        : {
            startServerCommand: `node scripts/e2e-server.ts ${PORT} ${SESSION} ${COMPRESSED}`,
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
      settings: live
        ? {}
        : {
            ...signedIn(),
            ...(process.env.GITHUB_ACTIONS === "true"
              ? { chromeFlags: "--no-sandbox" }
              : {}),
          },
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
