import { describe, expect, test, vi } from "vite-plus/test"
import {
  createErrorReporter,
  errorReporter,
  toReport,
} from "./error-reporting.ts"

type Send = (url: string, init: RequestInit) => Promise<Response>
const ok: Send = () => Promise.resolve(new Response(null, { status: 204 }))

describe("toReport", () => {
  test("takes message, stack, source and position from an error event", () => {
    const error = new TypeError("boom")
    const report = toReport("error", error, "/leads", {
      source: "https://app.example.test/a.js",
      line: 3,
      column: 7,
    })
    expect(report).toMatchObject({
      kind: "error",
      message: "TypeError: boom",
      route: "/leads",
      source: "https://app.example.test/a.js",
      line: 3,
      column: 7,
    })
    expect(report.stack).toContain("boom")
  })

  test("non-Error values become a short message", () => {
    expect(toReport("unhandledrejection", { reason: 1 }, "/").message).toBe(
      "Non-Error rejection: [object Object]"
    )
  })

  test("cuts long text to the server's limits", () => {
    const report = toReport("error", new Error("x".repeat(9000)), "/")
    expect(report.message.length).toBeLessThanOrEqual(4000)
    expect((report.stack ?? "").length).toBeLessThanOrEqual(8000)
  })
})

describe("createErrorReporter", () => {
  test("posts same-origin JSON with keepalive", async () => {
    const send = vi.fn<Send>(ok)
    const reporter = createErrorReporter(send)
    await reporter.report(toReport("boundary", new Error("a"), "/"))
    const [url, init] = send.mock.calls[0] ?? []
    expect(url).toBe("/api/client-errors")
    expect(init).toMatchObject({
      method: "POST",
      keepalive: true,
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
    })
  })

  test("sends the same error once and at most 5 per page", async () => {
    const send = vi.fn<Send>(ok)
    const reporter = createErrorReporter(send)
    const same = toReport("error", new Error("same"), "/")
    await reporter.report(same)
    await reporter.report(same)
    for (let i = 0; i < 10; i += 1) {
      await reporter.report(toReport("error", new Error(`e${i}`), "/"))
    }
    expect(send).toHaveBeenCalledTimes(5)
  })

  test("a failed send never throws (no report loops)", async () => {
    const reporter = createErrorReporter(() =>
      Promise.reject(new Error("offline"))
    )
    await expect(
      reporter.report(toReport("error", new Error("a"), "/"))
    ).resolves.toBeUndefined()
  })

  test("install listens for errors and rejections and can be undone", async () => {
    const send = vi.fn<Send>(ok)
    const reporter = createErrorReporter(send)
    const target = new EventTarget()
    const uninstall = reporter.install(target, () => "/now")
    target.dispatchEvent(
      Object.assign(new Event("error"), {
        error: new Error("thrown"),
        filename: "https://app.example.test/a.js",
        lineno: 1,
        colno: 2,
      })
    )
    target.dispatchEvent(
      Object.assign(new Event("unhandledrejection"), {
        reason: new Error("lost"),
      })
    )
    await Promise.resolve()
    expect(send).toHaveBeenCalledTimes(2)
    const body: unknown = JSON.parse(
      typeof send.mock.calls[0]?.[1].body === "string"
        ? send.mock.calls[0][1].body
        : ""
    )
    expect(body).toMatchObject({ kind: "error", route: "/now", line: 1 })
    uninstall()
    target.dispatchEvent(
      Object.assign(new Event("error"), { error: new Error("after") })
    )
    expect(send).toHaveBeenCalledTimes(2)
  })
})

describe("errorReporter (the page's instance)", () => {
  test("sends nothing on the server", async () => {
    const send = vi.spyOn(globalThis, "fetch")
    await errorReporter.report(toReport("error", new Error("ssr"), "/"))
    expect(send).not.toHaveBeenCalled()
  })

  test("uses fetch in the browser", async () => {
    vi.stubGlobal("window", {})
    const send = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null))
    await errorReporter.report(toReport("error", new Error("browser"), "/"))
    expect(send).toHaveBeenCalledWith("/api/client-errors", expect.anything())
    vi.unstubAllGlobals()
  })
})
