import { describe, expect, test, vi } from "vite-plus/test"
import {
  createErrorReporter,
  errorReporter,
  reportScreen,
  toReport,
} from "./error-reporting.ts"
import { ServerError } from "./hidden-error.ts"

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

describe("the id of a report (the error card shows it, DN-14)", () => {
  const answer = (status: number, id: string) =>
    new Response(null, { status, headers: { "x-request-id": id } })
  const boom = toReport("boundary", new Error("boom"), "/more/jobs", {
    routeId: "/_app/more/jobs",
  })

  test("is its request's, and the report names the failed route", async () => {
    const send = vi.fn<Send>(async () => answer(204, "id-1"))
    expect(boom.routeId).toBe("/_app/more/jobs")
    expect(await createErrorReporter(send).report(boom)).toBe("id-1")
  })

  test("the same error again: the same id, sent once", async () => {
    const send = vi.fn<Send>(async () => answer(204, "id-1"))
    const reporter = createErrorReporter(send)
    const both = [reporter.report(boom), reporter.report(boom)]
    expect(await Promise.all(both)).toEqual(["id-1", "id-1"])
    expect(send).toHaveBeenCalledTimes(1)
  })

  test("the same error on another route is another report", async () => {
    const send = vi.fn<Send>(async () => answer(204, "id"))
    const reporter = createErrorReporter(send)
    await reporter.report(boom)
    await reporter.report({ ...boom, routeId: "/_app/more/costs" })
    expect(send).toHaveBeenCalledTimes(2)
  })

  test("one that never got there goes again next time, five sends in all", async () => {
    const send = vi
      .fn<Send>(async () => answer(204, "id-2"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(answer(429, "refused"))
    const reporter = createErrorReporter(send)
    expect(await reporter.report(boom)).toBeUndefined()
    expect(await reporter.report(boom)).toBeUndefined()
    expect(await reporter.report(boom)).toBe("id-2")
    expect(await reporter.report(boom)).toBe("id-2")
    expect(send).toHaveBeenCalledTimes(3)
    const offline = vi.fn<Send>(() => Promise.reject(new Error("offline")))
    const stuck = createErrorReporter(offline)
    for (let i = 0; i < 9; i += 1) await stuck.report(boom)
    expect(offline).toHaveBeenCalledTimes(5)
  })

  test("none when the server refused it, it never arrived, or it wasn't sent", async () => {
    const refused = createErrorReporter(async () => answer(429, "id"))
    expect(await refused.report(boom)).toBeUndefined()
    const offline = createErrorReporter(() => Promise.reject(new Error("off")))
    expect(await offline.report(boom)).toBeUndefined()
    const full = createErrorReporter(async () => answer(204, "id"))
    for (let i = 0; i < 5; i += 1)
      await full.report(toReport("error", new Error(`e${i}`), "/"))
    expect(await full.report(boom)).toBeUndefined()
  })
})

describe("reportScreen", () => {
  const error = new Error("boom")
  const where = { route: "/more/jobs", routeId: "/_app/more/jobs" }

  test("reports the failed route, and shows the id when it comes", async () => {
    const report = vi.fn<typeof errorReporter.report>(async () => "id-1")
    const shown: unknown[] = []
    reportScreen(error, where, (id) => shown.push(id), { report })
    expect(shown).toEqual([])
    await Promise.resolve()
    expect(shown).toEqual(["id-1"])
    expect(report).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "boundary",
        message: "Error: boom",
        route: "/more/jobs",
        routeId: "/_app/more/jobs",
      })
    )
  })

  test("an error on the server is in its log already: that line's id", async () => {
    const report = vi.fn<typeof errorReporter.report>(async () => "id-1")
    const shown: unknown[] = []
    const show = (id: unknown) => shown.push(id)
    reportScreen(new ServerError("server-id"), where, show, { report })
    await Promise.resolve()
    expect(shown).toEqual(["server-id"])
    expect(report).not.toHaveBeenCalled()
  })

  test("not on a card that has gone", async () => {
    const shown: unknown[] = []
    const report = async () => "id-1"
    reportScreen(error, where, (id) => shown.push(id), { report })()
    await Promise.resolve()
    expect(shown).toEqual([])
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

describe("an app that stays open for days (DN-39)", () => {
  test("may send five again later, the same error too", async () => {
    vi.useFakeTimers()
    let id = 0
    const send = vi.fn<Send>(async () => {
      id += 1
      return new Response(null, { headers: { "x-request-id": `id-${id}` } })
    })
    const reporter = createErrorReporter(send)
    const nth = (n: number) => toReport("error", new Error(`e${n}`), "/")
    for (let n = 0; n < 9; n += 1) await reporter.report(nth(n))
    expect(await reporter.report(nth(8))).toBeUndefined()
    vi.advanceTimersByTime(9 * 60_000)
    expect(await reporter.report(nth(8))).toBeUndefined()
    vi.advanceTimersByTime(61_000)
    expect(await reporter.report(nth(8))).toBe("id-6")
    expect(await reporter.report(nth(0))).toBe("id-7")
    for (let n = 1; n < 8; n += 1) await reporter.report(nth(n))
    expect(send).toHaveBeenCalledTimes(10)
    vi.useRealTimers()
  })
})

test("a clock that was set back doesn't stop the reports", async () => {
  vi.useFakeTimers()
  const send = vi.fn<Send>(ok)
  const reporter = createErrorReporter(send)
  for (let n = 0; n < 6; n += 1)
    await reporter.report(toReport("error", new Error(`e${n}`), "/"))
  vi.setSystemTime(Date.now() - 6 * 60 * 60_000)
  await reporter.report(toReport("error", new Error("later"), "/"))
  expect(send).toHaveBeenCalledTimes(6)
  vi.useRealTimers()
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
