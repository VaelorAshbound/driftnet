import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { HEALTH_DB_TIMEOUT_MS, createHealth } from "./health"
import type { Limiter } from "./rate-limit"

const ok = async () => undefined
const down = () => Promise.reject(new Error("query health.ping failed"))
const never = () => new Promise<void>(() => undefined)

const allow: Limiter = { limit: async () => ({ success: true }) }
const deny: Limiter = { limit: async () => ({ success: false }) }

const get = (
  ping: () => Promise<void>,
  limiter = allow,
  headers: Record<string, string> = {}
) => createHealth(ping).request("/", { headers }, { HEALTH_LIMITER: limiter })

afterEach(() => {
  vi.useRealTimers()
})

describe("GET /api/health", () => {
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
