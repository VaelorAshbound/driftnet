import { describe, expect, test } from "vite-plus/test"
import { NO_CONTENT_CSP, pageCsp } from "../src/lib/csp.ts"
import { SECURITY_HEADERS } from "../src/server/security-headers.ts"
import {
  liveChecks,
  mayCarryToken,
  parseOrigin,
  type Fetch,
} from "./live-check.ts"

const ORIGIN = new URL("https://app.runtimedrift.dev")
const NONCE = "abcdefghijklmnopqrstuv"
const TOKEN = "0123456789abcdefghijklmnopqrstuvwxyzABCD"

type Route = { status: number; headers: Record<string, string>; body?: string }
type Routes = Record<string, Route>

function headersFor(csp: string, extra: Record<string, string> = {}) {
  return { ...SECURITY_HEADERS, "content-security-policy": csp, ...extra }
}

const page = (status: number): Route => ({
  status,
  headers: headersFor(pageCsp(NONCE), {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "private, no-store",
    "x-request-id": "req-1",
  }),
  body:
    `<!DOCTYPE html><html><head><script type="module" nonce="${NONCE}" ` +
    `src="/assets/main-AbC123.js"></script><script nonce="${NONCE}">` +
    "</script></head></html>",
})
const json = (status: number, body: unknown, extra = {}): Route => ({
  status,
  headers: headersFor(NO_CONTENT_CSP, {
    "content-type": "application/json",
    "x-request-id": "req-2",
    ...extra,
  }),
  body: JSON.stringify(body),
})

/** The live app as it should answer. */
function healthyRoutes(): Routes {
  return {
    "GET https://app.runtimedrift.dev/": page(200),
    "GET https://app.runtimedrift.dev/no-such-page": page(404),
    "GET https://app.runtimedrift.dev/assets/main-AbC123.js": {
      status: 200,
      headers: headersFor(NO_CONTENT_CSP, {
        "content-type": "text/javascript",
        "cache-control": "public, max-age=31536000, immutable",
      }),
      body: "export {}",
    },
    "GET https://app.runtimedrift.dev/api/health": json(
      200,
      { status: "ok" },
      { "cache-control": "no-store" }
    ),
    "GET https://app.runtimedrift.dev/api/health/db": json(
      200,
      { status: "ok" },
      { "cache-control": "no-store" }
    ),
    "GET https://app.runtimedrift.dev/api/nope": json(
      404,
      { error: {} },
      { "cache-control": "no-store" }
    ),
    "GET https://app.runtimedrift.dev/robots.txt": {
      status: 200,
      headers: headersFor(NO_CONTENT_CSP, { "content-type": "text/plain" }),
      body: "User-agent: *\nDisallow: /\n",
    },
    "GET http://app.runtimedrift.dev/": {
      status: 301,
      headers: { location: "https://app.runtimedrift.dev/" },
    },
    "POST https://app.runtimedrift.dev/__void/queue": page(404),
    "POST https://app.runtimedrift.dev/__void/scheduled": page(404),
    "GET https://app.runtimedrift.dev/__void/ready": {
      status: 200,
      headers: { "content-type": "application/json" },
      body: '{"ready":true,"versionId":"v1"}',
    },
  }
}

function fakeFetch(routes: Routes): Fetch {
  return (url, init) => {
    const key = `${init?.method ?? "GET"} ${url}`
    const route = routes[key]
    if (!route) return Promise.reject(new Error(`no route for ${key}`))
    expect(init?.redirect).toBe("manual")
    const token = new Headers(init?.headers).get("x-health-token")
    // The token goes to the database check and nowhere else: anywhere
    // else, the fake app fails that check.
    if (token !== null && !url.endsWith("/api/health/db")) {
      return Promise.resolve(new Response("token leaked", { status: 418 }))
    }
    if (url.endsWith("/api/health/db") && token !== TOKEN) {
      return Promise.resolve(Response.json({ error: {} }, { status: 404 }))
    }
    return Promise.resolve(
      new Response(route.body ?? null, {
        status: route.status,
        headers: route.headers,
      })
    )
  }
}

/** The route the fake app answers for `key`, to change in a test. */
function route(routes: Routes, key: string): Route {
  const found = routes[key]
  if (!found) throw new Error(`no route ${key}`)
  return found
}

/** Runs the checks; exactly one must fail. Returns its name and detail. */
async function onlyFailure(routes: Routes, token: string | undefined = TOKEN) {
  const checks = await liveChecks(fakeFetch(routes), ORIGIN, token)
  const failed = checks.filter((c) => !c.ok)
  expect(failed).toHaveLength(1)
  return { name: failed[0]?.name, detail: failed[0]?.detail ?? "" }
}

const HEALTH = "GET https://app.runtimedrift.dev/api/health"
const HOME = "GET https://app.runtimedrift.dev/"

describe("liveChecks", () => {
  test("a healthy deploy passes every check", async () => {
    const checks = await liveChecks(fakeFetch(healthyRoutes()), ORIGIN, TOKEN)
    expect(checks).toHaveLength(11)
    expect(checks.filter((c) => !c.ok)).toEqual([])
  })

  test("a missing security header fails that check, by name", async () => {
    const routes = healthyRoutes()
    delete route(routes, HEALTH).headers["X-Frame-Options"]
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /api/health")
    expect(detail).toContain("X-Frame-Options")
  })

  test("a page without its own nonce policy fails", async () => {
    const routes = healthyRoutes()
    route(routes, HOME).headers["content-security-policy"] = NO_CONTENT_CSP
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /")
    expect(detail).toContain("Content-Security-Policy")
  })

  test("a cacheable page fails", async () => {
    const routes = healthyRoutes()
    delete route(routes, HOME).headers["cache-control"]
    const { detail } = await onlyFailure(routes)
    expect(detail).toContain("Cache-Control missing")
  })

  test("a page without a request id fails", async () => {
    const routes = healthyRoutes()
    const notFound = "GET https://app.runtimedrift.dev/no-such-page"
    delete route(routes, notFound).headers["x-request-id"]
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /no-such-page")
    expect(detail).toContain("x-request-id missing")
  })

  test("a database that is down fails the owner's health check", async () => {
    const routes = healthyRoutes()
    routes["GET https://app.runtimedrift.dev/api/health/db"] = json(
      503,
      { status: "down" },
      { "cache-control": "no-store" }
    )
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /api/health/db")
    expect(detail).toContain("status 503, want 200")
    expect(detail).toContain("body is not ok")
  })

  test("a wrong token fails the owner's health check", async () => {
    const { name, detail } = await onlyFailure(healthyRoutes(), "wrong")
    expect(name).toBe("GET /api/health/db")
    expect(detail).toContain("status 404, want 200")
  })

  test("without a token the database check fails, unsent", async () => {
    const routes = healthyRoutes()
    delete routes["GET https://app.runtimedrift.dev/api/health/db"]
    const checks = await liveChecks(fakeFetch(routes), ORIGIN, undefined)
    expect(checks.filter((c) => !c.ok)).toEqual([
      {
        name: "GET /api/health/db",
        ok: false,
        detail: "LIVE_HEALTH_TOKEN not set",
      },
    ])
  })

  test("plain http that serves the page instead of redirecting fails", async () => {
    const routes = healthyRoutes()
    routes["GET http://app.runtimedrift.dev/"] = page(200)
    const { name } = await onlyFailure(routes)
    expect(name).toBe("GET http:// redirects")
  })

  test("a redirect to another host fails", async () => {
    const routes = healthyRoutes()
    routes["GET http://app.runtimedrift.dev/"] = {
      status: 301,
      headers: { location: "https://evil.example/" },
    }
    const { detail } = await onlyFailure(routes)
    expect(detail).toContain("is https://evil.example/")
  })

  test("a Void trigger route that answers fails", async () => {
    const routes = healthyRoutes()
    routes["POST https://app.runtimedrift.dev/__void/scheduled"] = {
      status: 401,
      headers: {},
    }
    const { name } = await onlyFailure(routes)
    expect(name).toBe("POST /__void/scheduled")
  })

  test("robots.txt that allows crawling fails", async () => {
    const routes = healthyRoutes()
    route(routes, "GET https://app.runtimedrift.dev/robots.txt").body =
      "User-agent: *\nAllow: /\n"
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /robots.txt")
    expect(detail).toBe("crawling allowed")
  })

  test("a request that can't be made fails its check, not the run", async () => {
    const routes = healthyRoutes()
    delete routes["GET https://app.runtimedrift.dev/__void/ready"]
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /__void/ready")
    expect(detail).toContain("request failed")
  })
  test.each([
    ["plain http", "http://app.runtimedrift.dev"],
    ["a lookalike host", "https://app.runtimedrift.dev.evil.example"],
    ["another deploy", "https://staging.runtimedrift.dev"],
  ])("to %s the token is never sent", async (_, origin) => {
    const sent: string[] = []
    const fetchFn: Fetch = (url, init) => {
      if (new Headers(init?.headers).has("x-health-token")) sent.push(url)
      return Promise.resolve(new Response(null, { status: 500 }))
    }
    const checks = await liveChecks(fetchFn, new URL(origin), TOKEN)
    expect(sent).toEqual([])
    expect(checks.find((c) => c.name === "GET /api/health/db")).toEqual({
      name: "GET /api/health/db",
      ok: false,
      detail: "token only sent to app.runtimedrift.dev or this machine",
    })
  })

  test("a trailing slash or path on the origin is ignored", async () => {
    const withPath = new URL("https://app.runtimedrift.dev/some/path/")
    const checks = await liveChecks(fakeFetch(healthyRoutes()), withPath, TOKEN)
    expect(checks.filter((c) => !c.ok)).toEqual([])
  })

  test.each([
    [
      "Rocket Loader",
      '<script src="/cdn-cgi/scripts/rocket-loader.min.js"></script>',
      "1 script(s) without the nonce; Cloudflare injected /cdn-cgi/ into it",
    ],
    [
      "the Web Analytics beacon",
      "<script defer src='https://static.cloudflareinsights.com/beacon" +
        '.min.js\' data-cf-beacon=\'{"token": "t"}\'></script>',
      "1 script(s) without the nonce; " +
        "Cloudflare injected cloudflareinsights.com into it",
    ],
    [
      "any other script",
      '<SCRIPT src="https://cdn.example/x.js"></SCRIPT>',
      "1 script(s) without the nonce",
    ],
    [
      "a script with another nonce",
      '<script nonce="other">alert(1)</script>',
      "1 script(s) without the nonce",
    ],
  ])("a page with %s added fails", async (_, script, expected) => {
    const routes = healthyRoutes()
    route(routes, HOME).body += script
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /")
    expect(detail).toBe(expected)
  })

  test("a page whose policy has no nonce fails its scripts too", async () => {
    const routes = healthyRoutes()
    const notFound = "GET https://app.runtimedrift.dev/no-such-page"
    route(routes, notFound).headers["content-security-policy"] =
      "default-src 'self'"
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /no-such-page")
    expect(detail).toBe(
      "Content-Security-Policy wrong; 2 script(s) without the nonce"
    )
  })

  test("a build script without the year-long cache fails", async () => {
    const routes = healthyRoutes()
    const asset = "GET https://app.runtimedrift.dev/assets/main-AbC123.js"
    route(routes, asset).headers["cache-control"] = "public, max-age=0"
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /assets/ (first script on /)")
    expect(detail).toContain("Cache-Control is public, max-age=0")
  })

  test("a home page that didn't load fails the asset check", async () => {
    const routes = healthyRoutes()
    delete routes[HOME]
    const checks = await liveChecks(fakeFetch(routes), ORIGIN, TOKEN)
    const asset = checks.find((c) => c.name.startsWith("GET /assets/"))
    expect(asset?.detail).toBe("home page not loaded")
  })

  test("an asset path that leaves /assets/ is not followed", async () => {
    const routes = healthyRoutes()
    route(routes, HOME).body =
      `<script nonce="${NONCE}" src="/assets/../api/health/db.js"></script>`
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /assets/ (first script on /)")
    expect(detail).toBe("no /assets/ script on the home page")
  })

  test("a home page with no build script fails the asset check", async () => {
    const routes = healthyRoutes()
    route(routes, HOME).body = "<!DOCTYPE html><html></html>"
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /assets/ (first script on /)")
    expect(detail).toBe("no /assets/ script on the home page")
  })

  test.each([
    ['{"ready":false}', "body is not ready: true"],
    ['{"ready":"true"}', "body is not ready: true"],
    ["null", "body is not ready: true"],
    ["ok", "body is not JSON"],
  ])("/__void/ready answering %s fails", async (body, expected) => {
    const routes = healthyRoutes()
    route(routes, "GET https://app.runtimedrift.dev/__void/ready").body = body
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /__void/ready")
    expect(detail).toBe(expected)
  })
})

describe("parseOrigin", () => {
  test("defaults to the production app", () => {
    expect(parseOrigin([])?.href).toBe("https://app.runtimedrift.dev/")
  })

  test("takes --origin", () => {
    const url = parseOrigin(["--origin", "http://localhost:4319"])
    expect(url?.origin).toBe("http://localhost:4319")
  })

  test.each([
    ["no value", ["--origin"]],
    ["not a URL", ["--origin", "app.runtimedrift.dev"]],
    ["another scheme", ["--origin", "ftp://app.runtimedrift.dev"]],
    ["the = form", ["--origin=https://staging.runtimedrift.dev"]],
    ["a misspelt flag", ["--orgin", "https://staging.runtimedrift.dev"]],
    ["--origin twice", ["--origin", "http://localhost:1", "--origin", "x"]],
    ["a flag as the value", ["--origin", "--verbose"]],
  ])("rejects %s", (_, argv) => {
    expect(parseOrigin(argv)).toBeNull()
  })
})

describe("mayCarryToken", () => {
  test.each([
    ["https://app.runtimedrift.dev", true],
    ["https://APP.runtimedrift.dev:443/x", true],
    ["https://app.runtimedrift.dev.evil.example", false],
    ["https://staging.runtimedrift.dev", false],
    ["https://localhost.evil.example", false],
    ["http://localhost:4319", true],
    ["http://127.0.0.1:4319", true],
    ["http://[::1]:4319", true],
    ["http://app.runtimedrift.dev", false],
    ["http://localhost.evil.example", false],
  ])("%s: %s", (origin, expected) => {
    expect(mayCarryToken(new URL(origin))).toBe(expected)
  })
})
