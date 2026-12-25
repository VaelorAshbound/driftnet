import { describe, expect, test } from "vite-plus/test"
import { NO_CONTENT_CSP, signInCsp, withReports } from "../src/lib/csp.ts"
import { SECURITY_HEADERS } from "../src/server/security-headers.ts"
import { HEALTH_TOKEN_MIN_LENGTH } from "../src/server/health.ts"
import {
  TOKEN_MIN_LENGTH,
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

const REPORTING = {
  "content-security-policy-report-only":
    "require-trusted-types-for 'script'; report-to csp",
  "reporting-endpoints": 'csp="/api/csp-reports"',
}

const signInPage = (): Route => ({
  status: 200,
  headers: headersFor(withReports(signInCsp(NONCE)), {
    ...REPORTING,
    "content-type": "text/html; charset=utf-8",
    "cache-control": "private, no-store",
    "x-request-id": "req-1",
  }),
  body:
    `<!DOCTYPE html><html><head><script type="module" nonce="${NONCE}" ` +
    `src="/assets/main-AbC123.js"></script><script nonce="${NONCE}">` +
    "</script></head></html>",
})
const toSignIn = (location: string): Route => ({
  status: 303,
  headers: headersFor(NO_CONTENT_CSP, {
    location,
    "cache-control": "no-store",
    "x-request-id": "req-3",
  }),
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
    "GET https://app.runtimedrift.dev/": toSignIn("/sign-in?next=%2F"),
    "GET https://app.runtimedrift.dev/no-such-page": toSignIn(
      "/sign-in?next=%2Fno-such-page"
    ),
    "GET https://app.runtimedrift.dev/sign-in": signInPage(),
    "GET https://app.runtimedrift.dev/sign-in?next=%2F": signInPage(),
    "GET https://app.runtimedrift.dev/sign-in?next=%2Fno-such-page":
      signInPage(),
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
      headers: headersFor(NO_CONTENT_CSP, {
        "content-type": "text/plain",
        "cache-control": "public, max-age=0, must-revalidate",
      }),
      body: "User-agent: *\nDisallow: /\n",
    },
    "GET http://app.runtimedrift.dev/": {
      status: 301,
      headers: { location: "https://app.runtimedrift.dev/" },
    },
    "POST https://app.runtimedrift.dev/__void/queue": toSignIn("/sign-in"),
    "POST https://app.runtimedrift.dev/__void/scheduled": toSignIn("/sign-in"),
    "POST https://app.runtimedrift.dev/__void/migrate": toSignIn("/sign-in"),
    "GET https://app.runtimedrift.dev/__void/ready": {
      status: 200,
      headers: { "content-type": "application/json" },
      body: '{"ready":true,"versionId":"v1"}',
    },
  }
}

/** Each page answer gets a fresh nonce, as the Worker gives it. */
function freshNonce(route: Route, n: number): Route {
  const nonce = `${NONCE}${n}`
  const swap = (v: string) => v.replaceAll(NONCE, nonce)
  const headers = Object.fromEntries(
    Object.entries(route.headers).map(([k, v]) => [k, swap(v)])
  )
  return { ...route, headers, body: route.body && swap(route.body) }
}

function fakeFetch(routes: Routes, opts: { sameNonce?: true } = {}): Fetch {
  let calls = 0
  return (url, init) => {
    const key = `${init?.method ?? "GET"} ${url}`
    const stored = routes[key]
    if (!stored) return Promise.reject(new Error(`no route for ${key}`))
    calls += 1
    const route = opts.sameNonce ? stored : freshNonce(stored, calls)
    expect(init?.redirect).toBe("manual")
    expect(init?.signal).toBeInstanceOf(AbortSignal)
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
/** Where a visitor who opens the app ends. */
const HOME = "GET https://app.runtimedrift.dev/sign-in?next=%2F"

const R = "https://app.runtimedrift.dev"
const ASSET = `GET ${R}/assets/main-AbC123.js`
const ASSET_STEP = "GET /assets/ (first script on /)"

/** Each fetched route and the check that judges it. */
const STEPS: [route: string, check: string][] = [
  [`GET ${R}/`, "GET /"],
  [`GET ${R}/no-such-page`, "GET /no-such-page"],
  [ASSET, ASSET_STEP],
  [`GET ${R}/api/health`, "GET /api/health"],
  [`GET ${R}/api/health/db`, "GET /api/health/db"],
  [`GET ${R}/api/nope`, "GET /api/nope"],
  [`GET ${R}/robots.txt`, "GET /robots.txt"],
  [`POST ${R}/__void/queue`, "POST /__void/queue"],
  [`POST ${R}/__void/scheduled`, "POST /__void/scheduled"],
  [`POST ${R}/__void/migrate`, "POST /__void/migrate"],
]

/** The routes whose answer comes from the Worker, with a request id. */
const FROM_WORKER = STEPS.filter(
  ([key]) => ![ASSET, `GET ${R}/robots.txt`].includes(key)
)

describe("liveChecks: every expectation is checked", () => {
  test.each(STEPS)(
    "%s without X-Frame-Options fails %s",
    async (key, check) => {
      const routes = healthyRoutes()
      delete route(routes, key).headers["X-Frame-Options"]
      const { name, detail } = await onlyFailure(routes)
      expect(name).toBe(check)
      expect(detail).toContain("X-Frame-Options missing or wrong")
    }
  )

  test.each(STEPS)(
    "%s with a cacheable answer fails %s",
    async (key, check) => {
      const routes = healthyRoutes()
      route(routes, key).headers["cache-control"] = "public, max-age=600"
      const { name, detail } = await onlyFailure(routes)
      expect(name).toBe(check)
      expect(detail).toContain("Cache-Control is public, max-age=600")
    }
  )

  test.each(FROM_WORKER)(
    "%s without a request id fails %s",
    async (key, check) => {
      const routes = healthyRoutes()
      delete route(routes, key).headers["x-request-id"]
      const { name, detail } = await onlyFailure(routes)
      expect(name).toBe(check)
      expect(detail).toContain("x-request-id missing")
    }
  )

  test.each(STEPS)(
    "%s still clearing site data fails %s",
    async (key, check) => {
      // An emergency build left in place would wipe the app on every load.
      const routes = healthyRoutes()
      route(routes, key).headers["clear-site-data"] = '"cache", "storage"'
      const { name, detail } = await onlyFailure(routes)
      expect(name).toBe(check)
      expect(detail).toContain(
        "Clear-Site-Data set: an emergency build left in place? (ADR 0002)"
      )
    }
  )

  test.each(STEPS)("%s with the wrong policy fails %s", async (key, check) => {
    const routes = healthyRoutes()
    route(routes, key).headers["content-security-policy"] = "default-src *"
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe(check)
    expect(detail).toContain("Content-Security-Policy wrong")
  })

  // DN-31: without them nobody hears that the policy broke a page.
  test.each(["Content-Security-Policy-Report-Only", "Reporting-Endpoints"])(
    "a page without %s is noticed",
    async (header) => {
      const routes = healthyRoutes()
      delete route(routes, HOME).headers[header.toLowerCase()]
      const { detail } = await onlyFailure(routes)
      expect(detail).toContain(`${header} missing or wrong`)
    }
  )

  test("pages are asked for as a browser would", async () => {
    const accepts = new Map<string, string | null>()
    const inner = fakeFetch(healthyRoutes())
    const spy: Fetch = (url, init) => {
      accepts.set(
        `${init?.method ?? "GET"} ${url}`,
        new Headers(init?.headers).get("accept")
      )
      return inner(url, init)
    }
    await liveChecks(spy, ORIGIN, TOKEN)
    for (const key of [
      `GET ${R}/`,
      `GET ${R}/no-such-page`,
      `POST ${R}/__void/queue`,
      `POST ${R}/__void/scheduled`,
      `POST ${R}/__void/migrate`,
    ]) {
      expect(accepts.get(key)).toContain("text/html")
    }
  })

  test("a nonce that repeats across pages fails (a cached page)", async () => {
    const checks = await liveChecks(
      fakeFetch(healthyRoutes(), { sameNonce: true }),
      ORIGIN,
      TOKEN
    )
    expect(checks.filter((c) => !c.ok).map((c) => [c.name, c.detail])).toEqual([
      ["GET /no-such-page", "nonce repeats an earlier page's"],
      ["POST /__void/queue", "nonce repeats an earlier page's"],
      ["POST /__void/scheduled", "nonce repeats an earlier page's"],
      ["POST /__void/migrate", "nonce repeats an earlier page's"],
    ])
  })
})

describe("liveChecks", () => {
  test("a healthy deploy passes every check", async () => {
    const checks = await liveChecks(fakeFetch(healthyRoutes()), ORIGIN, TOKEN)
    expect(checks).toHaveLength(12)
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
    const wrong = `${TOKEN.slice(0, -1)}x`
    const { name, detail } = await onlyFailure(healthyRoutes(), wrong)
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
    routes["GET http://app.runtimedrift.dev/"] = signInPage()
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

  test("a home page that shows a visitor the app itself fails", async () => {
    const routes = healthyRoutes()
    route(routes, `GET ${R}/`).status = 200
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /")
    expect(detail).toBe("status 200, want 303")
  })

  test("a home page that sends a visitor to another site fails", async () => {
    const routes = healthyRoutes()
    route(routes, `GET ${R}/`).headers["location"] = "https://evil.example/"
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /")
    expect(detail).toBe("Location is https://evil.example/")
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
      "1 script(s) or style(s) without the nonce; Cloudflare injected /cdn-cgi/ into it",
    ],
    [
      "the Web Analytics beacon",
      "<script defer src='https://static.cloudflareinsights.com/beacon" +
        '.min.js\' data-cf-beacon=\'{"token": "t"}\'></script>',
      "1 script(s) or style(s) without the nonce; " +
        "Cloudflare injected cloudflareinsights.com into it",
    ],
    [
      "any other script",
      '<SCRIPT src="https://cdn.example/x.js"></SCRIPT>',
      "1 script(s) or style(s) without the nonce",
    ],
    [
      "a script with another nonce",
      '<script nonce="other">alert(1)</script>',
      "1 script(s) or style(s) without the nonce",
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
    const notFound = `GET ${R}/sign-in?next=%2Fno-such-page`
    route(routes, notFound).headers["content-security-policy"] =
      "default-src 'self'"
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /no-such-page")
    expect(detail).toBe(
      "Content-Security-Policy wrong; 2 script(s) or style(s) without the nonce"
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

describe("liveChecks: the token is never printed", () => {
  test.each([
    [
      "a line break",
      `${TOKEN}\nSECRET`,
      "LIVE_HEALTH_TOKEN has characters a header can't carry",
    ],
    [
      "a carriage return",
      `SECRET\r${TOKEN}`,
      "LIVE_HEALTH_TOKEN has characters a header can't carry",
    ],
    [
      "a space",
      `SECRET ${TOKEN}`,
      "LIVE_HEALTH_TOKEN has characters a header can't carry",
    ],
    [
      "too few characters",
      "SECRET-short",
      "LIVE_HEALTH_TOKEN is shorter than 32 characters",
    ],
  ])("a token with %s fails unsent", async (_, token, expected) => {
    const sent: string[] = []
    const inner = fakeFetch(healthyRoutes())
    const spy: Fetch = (url, init) => {
      if (new Headers(init?.headers).has("x-health-token")) sent.push(url)
      return inner(url, init)
    }
    const checks = await liveChecks(spy, ORIGIN, token)
    expect(sent).toEqual([])
    expect(checks.filter((c) => !c.ok)).toEqual([
      { name: "GET /api/health/db", ok: false, detail: expected },
    ])
    expect(JSON.stringify(checks)).not.toContain("SECRET")
  })

  test("an error that quotes the token prints [token] instead", async () => {
    const quoting: Fetch = (_url, init) =>
      Promise.reject(
        new Error(
          `bad header ${new Headers(init?.headers).get("x-health-token")}`
        )
      )
    const checks = await liveChecks(quoting, ORIGIN, TOKEN)
    const db = checks.find((c) => c.name === "GET /api/health/db")
    expect(db?.detail).toBe("request failed: bad header [token]")
    expect(JSON.stringify(checks)).not.toContain(TOKEN)
  })

  test("the minimum length is the Worker's", () => {
    expect(TOKEN_MIN_LENGTH).toBe(HEALTH_TOKEN_MIN_LENGTH)
  })
})

describe("liveChecks: the page nonce rule", () => {
  test.each([
    ["the nonce with more after it", `<script nonce="${NONCE}x"></script>`],
    [
      "the nonce in another attribute",
      `<script data-nonce="${NONCE}"></script>`,
    ],
    [
      "the nonce in a later duplicate",
      `<script nonce="no" nonce="${NONCE}"></script>`,
    ],
    ["a style without it", "<style>body{}</style>"],
  ])("fails a page with %s", async (_, tag) => {
    const routes = healthyRoutes()
    route(routes, HOME).body += tag
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /")
    expect(detail).toBe("1 script(s) or style(s) without the nonce")
  })

  test.each([
    ["single quotes", `<script nonce='${NONCE}'></script>`],
    ["no quotes", `<script async nonce=${NONCE}></script>`],
    ["an uppercase attribute", `<SCRIPT NONCE="${NONCE}"></SCRIPT>`],
    ["a style with it", `<style nonce="${NONCE}">body{}</style>`],
  ])("passes a page with %s", async (_, tag) => {
    const routes = healthyRoutes()
    route(routes, HOME).body += tag
    const checks = await liveChecks(fakeFetch(routes), ORIGIN, TOKEN)
    expect(checks.filter((c) => !c.ok)).toEqual([])
  })

  test("an asset only named in data-src is not followed", async () => {
    const routes = healthyRoutes()
    route(routes, HOME).body =
      `<script nonce="${NONCE}" data-src="/assets/main-AbC123.js"></script>`
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe(ASSET_STEP)
    expect(detail).toBe("no /assets/ script on the home page")
  })

  test.each([
    "User-agent: *\nDisallow: /private\n",
    "User-agent: *\n# Disallow: /\n",
  ])("robots.txt %j allows crawling and fails", async (body) => {
    const routes = healthyRoutes()
    route(routes, `GET ${R}/robots.txt`).body = body
    const { name, detail } = await onlyFailure(routes)
    expect(name).toBe("GET /robots.txt")
    expect(detail).toBe("crawling allowed")
  })
})

describe("parseOrigin", () => {
  test("defaults to the production app", () => {
    expect(parseOrigin([])?.href).toBe("https://app.runtimedrift.dev/")
  })

  test("takes --origin after pnpm's --", () => {
    const url = parseOrigin(["--", "--origin", "http://localhost:4319"])
    expect(url?.origin).toBe("http://localhost:4319")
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
    ["https://app.runtimedrift.dev:8443", false],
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
