import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { HEALTH_DB_TIMEOUT_MS, createHealth } from "./health"
import type { Limiter } from "./rate-limit"

const ok = async () => undefined
const down = () => Promise.reject(new Error("query health.ping failed"))
const never = () => new Promise<void>(() => undefined)

const allow: Limiter = { limit: async () => ({ success: true }) }
const deny: Limiter = { limit: async () => ({ success: false }) }

// The database check is the owner's (DN-6 audit): a stranger must not keep
// Neon awake or learn whether it is up. It needs the token, sent in a
// header (never in a URL: traces keep URLs).
const TOKEN = "0123456789abcdefghijklmnopqrstuvwxyzABCD"

/** The health routes with HEALTH_TOKEN set to `token`. */
const health = (ping: () => Promise<void>, token: string | undefined) => ({
  request: (
    path: string,
    init: RequestInit,
    env: { HEALTH_LIMITER: Limiter }
  ) => createHealth(ping).request(path, init, { ...env, HEALTH_TOKEN: token }),
})

/** GET /api/health/db with the right token, unless `headers` says else. */
const get = (
  ping: () => Promise<void>,
  limiter = allow,
  headers: Record<string, string> = {}
) =>
  health(ping, TOKEN).request(
    "/db",
    { headers: { "x-health-token": TOKEN, ...headers } },
    { HEALTH_LIMITER: limiter }
  )

const NOT_FOUND = {
  error: { code: "NOT_FOUND", message: "No such API route." },
}

afterEach(() => {
  vi.useRealTimers()
})

describe("GET /api/health/db", () => {
  test("answers 200 when the database answers, and clears its timer", async () => {
    vi.useFakeTimers()
    const res = await get(ok)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: "ok" })
    expect(vi.getTimerCount()).toBe(0)
  })

  test("answers 503 and logs foundation.health.degraded when the ping fails", async () => {
    const logs = captureLogs()
    vi.useFakeTimers()
    const res = await get(down)
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ status: "down" })
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(vi.getTimerCount()).toBe(0)
    logs.expectLogged("foundation.health.degraded", {
      level: "warn",
      reason: "error",
    })
  })

  test(`answers 503 when the ping takes over ${HEALTH_DB_TIMEOUT_MS} ms`, async () => {
    vi.useFakeTimers()
    const logs = captureLogs()
    const pending = get(never)
    await vi.advanceTimersByTimeAsync(HEALTH_DB_TIMEOUT_MS)
    const res = await pending
    expect(res.status).toBe(503)
    logs.expectLogged("foundation.health.degraded", { reason: "timeout" })
  })

  test("a ping that throws before it is a promise still answers 503", async () => {
    const logs = captureLogs()
    const throwsNow = (): Promise<void> => {
      throw new Error("no connection string")
    }
    const res = await get(throwsNow)
    expect(res.status).toBe(503)
    logs.expectLogged("foundation.health.degraded", { reason: "error" })
  })

  test("is never cached", async () => {
    const res = await get(ok)
    expect(res.headers.get("cache-control")).toBe("no-store")
  })

  test("answers 429 past the rate limit, without touching the database", async () => {
    const logs = captureLogs()
    let pinged = false
    const res = await get(async () => {
      pinged = true
    }, deny)
    expect(res.status).toBe(429)
    expect(res.headers.get("retry-after")).toBe("60")
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.json()).toEqual({
      error: {
        code: "RATE_LIMITED",
        message: "Too many health checks.",
        data: { retryAfterSeconds: 60 },
      },
    })
    expect(pinged).toBe(false)
    logs.expectLogged("foundation.health.rate-limited", { level: "warn" })
  })

  test("counts per client IP, per /64 for IPv6", async () => {
    const keys: string[] = []
    const spy: Limiter = {
      limit: async ({ key }) => {
        keys.push(key)
        return { success: true }
      },
    }
    await get(ok, spy, { "cf-connecting-ip": "203.0.113.7" })
    await get(ok, spy, { "cf-connecting-ip": "2001:db8:1:2:3:4:5:6" })
    expect(keys).toEqual(["203.0.113.7", "2001:db8:1:2::/64"])
  })
})

describe("GET /api/health/db: owner only", () => {
  test.each([
    ["no token", {}],
    ["a wrong token", { "x-health-token": `${TOKEN.slice(1)}x` }],
    ["a prefix of the token", { "x-health-token": TOKEN.slice(0, 20) }],
  ])("%s: the API's 404, logged, database untouched", async (_, headers) => {
    const logs = captureLogs()
    let pinged = false
    const res = await health(async () => {
      pinged = true
    }, TOKEN).request("/db", { headers }, { HEALTH_LIMITER: allow })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual(NOT_FOUND)
    expect(pinged).toBe(false)
    logs.expectLogged("foundation.health.denied", { level: "warn" })
  })

  test.each([
    ["unset", undefined],
    ["too short to be a secret", "short-token"],
  ])("a token that is %s opens nothing", async (_, token) => {
    const res = await health(ok, token).request(
      "/db",
      { headers: { "x-health-token": token ?? "" } },
      { HEALTH_LIMITER: allow }
    )
    expect(res.status).toBe(404)
  })

  test("the token in the query string is ignored", async () => {
    const res = await health(ok, TOKEN).request(
      `/db?token=${TOKEN}&x-health-token=${TOKEN}`,
      {},
      { HEALTH_LIMITER: allow }
    )
    expect(res.status).toBe(404)
  })

  test("the rate limit comes first", async () => {
    const res = await health(ok, TOKEN).request(
      "/db",
      {},
      { HEALTH_LIMITER: deny }
    )
    expect(res.status).toBe(429)
  })
})

describe("GET /api/health: public, the Worker only", () => {
  test("answers 200 ok, never cached, without touching the database", async () => {
    let pinged = false
    const res = await health(async () => {
      pinged = true
    }, TOKEN).request("/", {}, { HEALTH_LIMITER: allow })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: "ok" })
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(pinged).toBe(false)
  })

  test("is rate limited too", async () => {
    const res = await health(ok, TOKEN).request(
      "/",
      {},
      { HEALTH_LIMITER: deny }
    )
    expect(res.status).toBe(429)
  })
})
