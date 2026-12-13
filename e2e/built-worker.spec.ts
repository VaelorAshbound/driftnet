import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { expect, test } from "@playwright/test"

// DN-6: what Void actually hands Cloudflare (dist/server/wrangler.json, from
// `vp build`, which test:e2e runs first). test/worker-config.test.ts pins
// void.config.ts; this catches a Void upgrade that drops or rewrites a key.
const built = JSON.parse(
  readFileSync("dist/server/wrangler.json", "utf8")
) as Record<string, unknown>

test("the built Worker keeps the DN-6 settings", () => {
  expect(built.routes).toEqual([
    { pattern: "app.runtimedrift.dev", custom_domain: true },
  ])
  expect(built.workers_dev).toBe(false)
  expect(built.preview_urls).toBe(false)
  expect(built.placement).toEqual({ mode: "smart" })
  expect(built.ratelimits).toEqual([
    {
      name: "CLIENT_ERRORS_LIMITER",
      namespace_id: "7341",
      simple: { limit: 10, period: 60 },
    },
    {
      name: "HEALTH_LIMITER",
      namespace_id: "7342",
      simple: { limit: 30, period: 60 },
    },
    {
      name: "PUSH_SPIKE_LIMITER",
      namespace_id: "7343",
      simple: { limit: 10, period: 60 },
    },
  ])
})

// Static files never reach the Worker, so public/_headers is what secures
// them, and the Worker's own answers get the list in src/server/entry.ts.
// An assets binding or run_worker_first would change both: Void's build
// would then serve a static file in place of a Worker 404 (createAssetFallback),
// without our headers. Rethink the header split before adding either.
test("static files stay outside the Worker", () => {
  expect(built.assets).toEqual({
    directory: "../client",
    html_handling: "drop-trailing-slash",
  })
})

// DN-7: /dev/* pages are dev only. In a production build their route answers
// 404 and their code is left out: no built file holds the page's heading, or
// code that only the page and its measuring module have.
const DEVICE_PAGE_MARKERS = [
  "Device diagnostics",
  "Rotate the phone to measure",
  "getHighEntropyValues",
  "safe-area-inset",
]
test("the dev-only device page isn't in the build", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]
    )
  const built = files("dist").filter((f) => /\.(m?js|html)$/.test(f))
  expect(built.length).toBeGreaterThan(0)
  const holding = built.filter((f) => {
    const code = readFileSync(f, "utf8")
    return DEVICE_PAGE_MARKERS.some((marker) => code.includes(marker))
  })
  expect(holding).toEqual([])
})
