import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { HEALTH_DB_TIMEOUT_MS, createHealth } from "./health"

const ok = async () => undefined
const down = () => Promise.reject(new Error("query health.ping failed"))
const never = () => new Promise<void>(() => undefined)

const get = (ping: () => Promise<void>) => createHealth(ping).request("/")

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
})
