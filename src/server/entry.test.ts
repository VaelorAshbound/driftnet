import { readFileSync } from "node:fs"
import { describe, expect, test } from "vite-plus/test"
import { handleRequest } from "./entry"
import { NO_CONTENT_CSP, SW_CSP } from "#/lib/csp"
import { HOLDS_DATA } from "#/lib/kept"
import { SECURITY_HEADERS } from "./security-headers"

const page = () =>
  new Response("<!doctype html><title>Driftnet</title>", {
    headers: { "content-type": "text/html; charset=utf-8" },
  })

function run(
  path: string,
  routes: Partial<Parameters<typeof handleRequest>[1]> = {}
) {
  return handleRequest(new Request(`https://app.runtimedrift.dev${path}`), {
    api: () => Response.json({ status: "ok" }),
    start: page,
    signedIn: () => true,
    ...routes,
  })
}

function expectSecured(response: Response) {
  const sent = Object.keys(SECURITY_HEADERS).map((name) => [
    name,
    response.headers.get(name),
  ])
  expect(Object.fromEntries(sent)).toEqual(SECURITY_HEADERS)
}

describe("handleRequest: every answer the Worker makes carries the header list", () => {
  test("/api goes to Hono, the rest to Start", async () => {
    expect(await (await run("/api/health")).json()).toEqual({ status: "ok" })
    expect(await (await run("/")).text()).toContain("<title>Driftnet</title>")
    expect(await (await run("/apiary")).text()).toContain("<title>")
  })

  test.each([["/"], ["/api/health"], ["/no-such-page"]])("%s", async (path) => {
    const response = await run(path, {
      start: () => new Response("Not Found", { status: 404 }),
    })
    expectSecured(response)
    expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/)
  })

  test("a crash still answers with the list", async () => {
    const response = await run("/", {
      start: () => {
        throw new Error("boom")
      },
    })
    expect(response.status).toBe(500)
    expectSecured(response)
  })

  test("keeps the status, body and the route's own headers", async () => {
    const response = await run("/old", {
      start: () =>
        new Response(null, {
          status: 307,
          headers: { location: "/new", "cache-control": "no-store" },
        }),
    })
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("/new")
    expect(response.headers.get("cache-control")).toBe("no-store")
    expectSecured(response)
  })

  test("a redirect's immutable headers are not a problem", async () => {
    const response = await run("/go", {
      start: () => Response.redirect("https://app.runtimedrift.dev/", 302),
    })
    expect(response.status).toBe(302)
    expectSecured(response)
  })
})

describe("handleRequest: Content-Security-Policy", () => {
  test("an answer without a policy gets the allow-nothing one", async () => {
    for (const path of ["/api/health", "/no-such-page"]) {
      const response = await run(path, {
        start: () => new Response("Not Found", { status: 404 }),
      })
      expect(response.headers.get("content-security-policy")).toBe(
        NO_CONTENT_CSP
      )
    }
  })

  test("a page keeps the policy Start set for it (its nonce)", async () => {
    const pagePolicy = "default-src 'none'; script-src 'self' 'nonce-xyz'"
    const response = await run("/", {
      start: () =>
        new Response("<!doctype html>", {
          headers: { "content-security-policy": pagePolicy },
        }),
    })
    expect(response.headers.get("content-security-policy")).toBe(pagePolicy)
  })

  test("a crash's 500 gets the allow-nothing policy", async () => {
    const response = await run("/", {
      start: () => {
        throw new Error("boom")
      },
    })
    expect(response.headers.get("content-security-policy")).toBe(NO_CONTENT_CSP)
  })
})

describe("handleRequest: Cache-Control", () => {
  test("an answer without one is never stored", async () => {
    const json = await run("/api/nope", {
      api: () => Response.json({ error: {} }, { status: 404 }),
    })
    expect(json.headers.get("cache-control")).toBe("no-store")
  })

  test("a crash's 500 is never stored", async () => {
    const crash = await run("/", {
      start: () => {
        throw new Error("boom")
      },
    })
    expect(crash.status).toBe(500)
    expect(crash.headers.get("cache-control")).toBe("no-store")
  })

  test("a route's own Cache-Control is kept", async () => {
    const own = await run("/", {
      start: () =>
        new Response("<!doctype html>", {
          headers: { "cache-control": "private, no-store" },
        }),
    })
    expect(own.headers.get("cache-control")).toBe("private, no-store")
  })

  test("but not on a page with data in it: nobody keeps that one", async () => {
    const page = await run("/", {
      start: () =>
        new Response("<!doctype html>", {
          headers: { "cache-control": "max-age=60", [HOLDS_DATA]: "leads" },
        }),
    })
    expect(page.headers.get("cache-control")).toBe("private, no-store")
  })
})

describe("handleRequest: an emergency deploy (ADR 0002, incident rule)", () => {
  const emergency = (path: string) =>
    handleRequest(
      new Request(`https://app.runtimedrift.dev${path}`),
      {
        api: () => Response.json({ status: "ok" }),
        start: page,
        signedIn: () => true,
      },
      { emergency: true }
    )

  test("pages clear the browser's caches and storage", async () => {
    // Storage holds the service worker and every cache an XSS could have
    // written; cookies stay, so the owner stays signed in.
    const res = await emergency("/")
    expect(res.headers.get("clear-site-data")).toBe('"cache", "storage"')
  })

  test("/api answers don't: a fetch can't clear an open screen's data", async () => {
    const res = await emergency("/api/health")
    expect(res.headers.get("clear-site-data")).toBeNull()
  })

  test("a normal deploy clears nothing", async () => {
    expect((await run("/")).headers.get("clear-site-data")).toBeNull()
  })
})

describe("SECURITY_HEADERS", () => {
  test("HSTS for this host only: a year, no subdomains, no preload", () => {
    expect(SECURITY_HEADERS["Strict-Transport-Security"]).toBe(
      "max-age=31536000"
    )
  })

  test("never indexed", () => {
    expect(SECURITY_HEADERS["X-Robots-Tag"]).toBe("noindex, nofollow")
  })
})

// public/_headers without blank lines and comments.
const headersRules = readFileSync("public/_headers", "utf8")
  .split("\n")
  .filter((line) => line.trim() !== "" && !line.trim().startsWith("#"))

describe("public/_headers: static files get the same list", () => {
  const all = headersRules
  // The service worker's own rule (DN-10) is checked by itself below; the
  // other two rules are checked without it.
  const swAt = all.indexOf("/sw.js")
  const nextRule = all.findIndex(
    (line, i) => i > swAt && !line.startsWith("  ")
  )
  const swEnd = nextRule < 0 ? all.length : nextRule
  const lines = swAt < 0 ? all : [...all.slice(0, swAt), ...all.slice(swEnd)]
  const assetsAt = lines.indexOf("/assets/*")

  test("the rule for every path: the list plus the allow-nothing policy", () => {
    expect(lines[0]).toBe("/*")
    const { "Content-Security-Policy": csp, ...headers } = Object.fromEntries(
      lines.slice(1, assetsAt).map((line) => {
        expect(line).toMatch(/^ {2}\S/)
        const at = line.indexOf(":")
        return [line.slice(0, at).trim(), line.slice(at + 1).trim()]
      })
    )
    expect(headers).toEqual(SECURITY_HEADERS)
    expect(csp).toBe(NO_CONTENT_CSP)
  })

  test("then hashed build files: cached for a year, nothing else", () => {
    // Vite fingerprints every file under /assets/, so a new build is a
    // new name; the long cache never serves an old file for a new page.
    expect(assetsAt).toBeGreaterThan(1)
    expect(lines.slice(assetsAt)).toEqual([
      "/assets/*",
      "  Cache-Control: public, max-age=31536000, immutable",
    ])
  })
})

describe("public/_headers: the service worker's rule", () => {
  const all = headersRules

  test("after /*, it swaps the allow-nothing policy for the worker's", () => {
    const swAt = all.indexOf("/sw.js")
    expect(swAt).toBeGreaterThan(all.indexOf("/*"))
    expect(all.slice(swAt, swAt + 4)).toEqual([
      "/sw.js",
      "  ! Content-Security-Policy",
      `  Content-Security-Policy: ${SW_CSP}`,
      "/assets/*",
    ])
  })
})

describe("public/robots.txt", () => {
  test("disallows every crawler everywhere", () => {
    expect(readFileSync("public/robots.txt", "utf8")).toBe(
      "User-agent: *\nDisallow: /\n"
    )
  })
})
