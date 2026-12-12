import { describe, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { withLogContext } from "../log.ts"
import { timedFetch } from "./fetch.ts"

describe("timedFetch", () => {
  test("logs host, status and duration, never the path or query", async () => {
    const logs = captureLogs()
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok"))
    const res = await withLogContext({ requestId: "r1" }, () =>
      timedFetch(
        "hn",
        "https://hacker-news.firebaseio.com/v0/item/1.json?print=pretty"
      )
    )
    expect(res.status).toBe(200)
    const line = logs.expectLogged("foundation.fetch.completed", {
      service: "hn",
      host: "hacker-news.firebaseio.com",
      method: "GET",
      status: 200,
      requestId: "r1",
      level: "info",
    })
    expect(line.durationMs).toBeTypeOf("number")
    expect(JSON.stringify(line)).not.toContain("item/1")
  })

  test("a 5xx answer logs a warning", async () => {
    const logs = captureLogs()
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("", { status: 502 })
    )
    await timedFetch(
      "x",
      new Request("https://api.example.com/a", { method: "POST" })
    )
    logs.expectLogged("foundation.fetch.completed", {
      status: 502,
      method: "POST",
      level: "warn",
    })
  })

  test("a network failure is logged redacted and rethrown", async () => {
    const logs = captureLogs()
    vi.spyOn(globalThis, "fetch").mockRejectedValue(
      new TypeError("connect failed for jane@example.com")
    )
    await expect(
      timedFetch("x", new URL("https://api.example.com/"))
    ).rejects.toThrow("connect failed")
    logs.expectLogged("foundation.fetch.failed", {
      host: "api.example.com",
      level: "warn",
      error: expect.objectContaining({ message: "connect failed for [email]" }),
    })
  })
})
