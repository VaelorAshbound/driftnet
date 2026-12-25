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
  expect(built.placement).toEqual({ region: "aws:us-east-1" })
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
      name: "SIGN_IN_LIMITER",
      namespace_id: "7344",
      simple: { limit: 20, period: 60 },
    },
    {
      name: "PUSH_SPIKE_LIMITER",
      namespace_id: "7343",
      simple: { limit: 10, period: 60 },
    },
    {
      name: "CSP_REPORTS_LIMITER",
      namespace_id: "7345",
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

// DN-13: the page CSP (src/lib/csp.ts) allows fonts, images and styles only
// from 'self', so a data: URL is blocked. Vite inlines assets under 4 KiB as
// data: URLs unless build.assetsInlineLimit says no (vite.config.ts); the
// font's small Cyrillic subset was the first to hit it. Both forms count:
// base64 (data:font/woff2;base64,…) and URL-encoded (data:image/svg+xml,…).
test("no built script or stylesheet inlines an asset as a data: URL", () => {
  const dir = "dist/client/assets"
  const inlined = readdirSync(dir)
    .filter((name) => /\.(css|js)$/.test(name))
    .filter((name) =>
      /data:(?:image|font|application|text|audio|video)\/[\w+.-]+[;,]/.test(
        readFileSync(`${dir}/${name}`, "utf8")
      )
    )
  expect(inlined).toEqual([])
})

// DN-13: /dev/kit is dev only. Its route answers 404 in a build
// (e2e/a11y.spec.ts), and nothing the page draws ships, to the browser or
// in the Worker.
test("the dev-only component kit isn't in the build", () => {
  const markers = [
    "Component kit",
    "kit-solid",
    "Code accepted.",
    "Rows and switches",
    "kit-leads",
    // From the route itself, not the view: its toast.
    "kit-offer-removed",
    "Feedback and overlays",
  ]
  const files = readdirSync("dist", { recursive: true, encoding: "utf8" })
    .filter((name) => /\.(css|js|json|html)$/.test(name))
    .map((name) => join("dist", name))
  expect(files.length).toBeGreaterThan(0)
  const found = files.filter((file) => {
    const code = readFileSync(file, "utf8")
    return markers.some((marker) => code.includes(marker))
  })
  expect(found).toEqual([])
})

// DN-41: cn() merges classes with tables made at build time
// (scripts/lib/class-tables.ts). `cn/config` would make them in the browser
// instead, on every visit, with a compiler of 7 kB.
test("the browser doesn't get the compiler of the class tables", () => {
  const dir = "dist/client/assets"
  const compilers = readdirSync(dir)
    .filter((name) => name.endsWith(".js"))
    .filter((name) =>
      readFileSync(`${dir}/${name}`, "utf8").includes("conflictingClassGroups")
    )
  expect(compilers).toEqual([])
})
