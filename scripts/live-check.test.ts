import { describe, expect, test } from "vite-plus/test"
import { NO_CONTENT_CSP, pageCsp } from "../src/lib/csp.ts"
import { SECURITY_HEADERS } from "../src/server/security-headers.ts"
import { liveChecks, type Fetch } from "./live-check.ts"

const ORIGIN = "https://app.example.test"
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
  body: "<!DOCTYPE html><html></html>",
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
    "GET https://app.example.test/": page(200),
    "GET https://app.example.test/no-such-page": page(404),
    "GET https://app.example.test/api/health": json(
      200,
      { status: "ok" },
      { "cache-control": "no-store" }
    ),
    "GET https://app.example.test/api/health/db": json(
      200,
      { status: "ok" },
      { "cache-control": "no-store" }
    ),
    "GET https://app.example.test/api/nope": json(
      404,
      { error: {} },
      { "cache-control": "no-store" }
    ),
    "GET https://app.example.test/robots.txt": {
      status: 200,
      headers: headersFor(NO_CONTENT_CSP, { "content-type": "text/plain" }),
      body: "User-agent: *\nDisallow: /\n",
    },
    "GET http://app.example.test/": {
      status: 301,
      headers: { location: "https://app.example.test/" },
    },
    "POST https://app.example.test/__void/queue": page(404),
    "POST https://app.example.test/__void/scheduled": page(404),
    "GET https://app.example.test/__void/ready": {
      status: 200,
      headers: {},
      body: "ok",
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

const HEALTH = "GET https://app.example.test/api/health"
const HOME = "GET https://app.example.test/"

describe("liveChecks", () => {
  test("a healthy deploy passes every check", async () => {
    const checks = await liveChecks(fakeFetch(healthyRoutes()), ORIGIN, TOKEN)
    expect(checks).toHaveLength(10)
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
    const notFound = "GET https://app.example.test/no-such-page"
    delete route(routes, notFound).headers["x-request-id"]
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /no-such-page")
    expect(detail).toContain("x-request-id missing")
  })

  test("a database that is down fails the owner's health check", async () => {
    const routes = healthyRoutes()
    routes["GET https://app.example.test/api/health/db"] = json(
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
    delete routes["GET https://app.example.test/api/health/db"]
    const checks = await liveChecks(fakeFetch(routes), ORIGIN, undefined)
    expect(checks.filter((c) => !c.ok)).toEqual([
      { name: "GET /api/health/db", ok: false, detail: "HEALTH_TOKEN not set" },
    ])
  })

  test("plain http that serves the page instead of redirecting fails", async () => {
    const routes = healthyRoutes()
    routes["GET http://app.example.test/"] = page(200)
    const { name } = await onlyFailure(routes)
    expect(name).toBe("GET http:// redirects")
  })

  test("a redirect to another host fails", async () => {
    const routes = healthyRoutes()
    routes["GET http://app.example.test/"] = {
      status: 301,
      headers: { location: "https://evil.example/" },
    }
    const { detail } = await onlyFailure(routes)
    expect(detail).toContain("is https://evil.example/")
  })

  test("a Void trigger route that answers fails", async () => {
    const routes = healthyRoutes()
    routes["POST https://app.example.test/__void/scheduled"] = {
      status: 401,
      headers: {},
    }
    const { name } = await onlyFailure(routes)
    expect(name).toBe("POST /__void/scheduled")
  })

  test("robots.txt that allows crawling fails", async () => {
    const routes = healthyRoutes()
    route(routes, "GET https://app.example.test/robots.txt").body =
      "User-agent: *\nAllow: /\n"
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /robots.txt")
    expect(detail).toBe("crawling allowed")
  })

  test("a request that can't be made fails its check, not the run", async () => {
    const routes = healthyRoutes()
    delete routes["GET https://app.example.test/__void/ready"]
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /__void/ready")
    expect(detail).toContain("request failed")
  })
})
