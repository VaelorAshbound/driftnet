import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { HEALTH_DB_TIMEOUT_MS, createHealth } from "./health"
import { API_NOT_FOUND } from "./not-found"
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

/** A request to the health routes, HEALTH_TOKEN set to `token`. */
function call(
  path: string,
  options: {
    ping?: () => Promise<void>
    token?: string
    headers?: Record<string, string>
    limiter?: Limiter
  } = {}
) {
  const { ping = ok, token, headers = {}, limiter = allow } = options
  return createHealth(ping).request(
    path,
    { headers },
    { HEALTH_LIMITER: limiter, HEALTH_TOKEN: token }
  )
}

/** GET /api/health/db with the right token, unless `headers` says else. */
const get = (
  ping: () => Promise<void>,
  limiter = allow,
  headers: Record<string, string> = {}
) =>
  call("/db", {
    ping,
    token: TOKEN,
    limiter,
    headers: { "x-health-token": TOKEN, ...headers },
  })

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
  // One character off at the start, one at the end: a compare that stops
  // early or keeps only the last difference lets one of them through.
  const firstOff = `x${TOKEN.slice(1)}`
  const lastOff = `${TOKEN.slice(0, -1)}x`

  test.each([
    ["no token", {}],
    ["a wrong first character", { "x-health-token": firstOff }],
    ["a wrong last character", { "x-health-token": lastOff }],
    ["a prefix of the token", { "x-health-token": TOKEN.slice(0, 20) }],
    ["the token and more", { "x-health-token": `${TOKEN}x` }],
  ])("%s: the API's 404, logged, database untouched", async (_, headers) => {
    const logs = captureLogs()
    let pinged = false
    const ping = async () => {
      pinged = true
    }
    const res = await call("/db", { ping, token: TOKEN, headers })
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual(API_NOT_FOUND)
    expect(pinged).toBe(false)
    logs.expectLogged("foundation.health.denied", {
      level: "warn",
      reason: "mismatch",
    })
    // What the caller sent never reaches the logs, not even a short guess
    // the redaction rules would let through.
    expect(JSON.stringify(logs.lines)).not.toContain(TOKEN.slice(0, 20))
  })

  test.each([
    ["unset", undefined, "no-secret"],
    ["too short to be a secret", "short-token", "weak-secret"],
  ])("a secret that is %s opens nothing", async (_, token, reason) => {
    const logs = captureLogs()
    const headers = { "x-health-token": token ?? "" }
    const res = await call("/db", { token, headers })
    expect(res.status).toBe(404)
    // The reason is for the owner's logs only: the answer is the same.
    expect(await res.json()).toEqual(API_NOT_FOUND)
    logs.expectLogged("foundation.health.denied", { reason })
    expect(JSON.stringify(logs.lines)).not.toContain(token ?? "unset")
  })

  test("the token in the query string is ignored", async () => {
    const path = `/db?token=${TOKEN}&x-health-token=${TOKEN}`
    expect((await call(path, { token: TOKEN })).status).toBe(404)
  })

  test("the rate limit comes first", async () => {
    const res = await call("/db", { token: TOKEN, limiter: deny })
    expect(res.status).toBe(429)
  })
})

describe("GET /api/health: public, the Worker only", () => {
  test("answers 200 ok, never cached, without touching the database", async () => {
    let pinged = false
    const ping = async () => {
      pinged = true
    }
    const res = await call("/", { ping, token: TOKEN })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: "ok" })
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(pinged).toBe(false)
  })

  test("is rate limited too", async () => {
    expect((await call("/", { limiter: deny })).status).toBe(429)
  })
})
