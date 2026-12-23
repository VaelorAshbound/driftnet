import { describe, expect, test } from "vite-plus/test"
import { assertRedacted, captureLogs } from "#test/support/logs.ts"
import { currentLogContext, log, setLogDebug, withLogContext } from "./log.ts"

describe("structured logger", () => {
  test("writes one object per event, module taken from the event name", () => {
    const logs = captureLogs()
    log.info("foundation.test.done", { count: 3 })
    logs.expectLogged("foundation.test.done", {
      level: "info",
      module: "foundation",
      count: 3,
    })
    logs.restore()
  })

  test("every line inside a request carries its context", async () => {
    const logs = captureLogs()
    await withLogContext(
      { requestId: "req-1", entryPoint: "http" },
      async () => {
        await Promise.resolve()
        log.warn("foundation.test.slow", { durationMs: 900 })
      }
    )
    logs.expectLogged("foundation.test.slow", {
      requestId: "req-1",
      entryPoint: "http",
    })
    expect(currentLogContext()).toEqual({})
    logs.restore()
  })

  test("undefined context fields are left out", () => {
    withLogContext({ requestId: "r", cfRay: undefined }, () => {
      expect(currentLogContext()).toEqual({ requestId: "r" })
    })
  })

  test("nested context adds fields, the outer one survives", () => {
    withLogContext({ requestId: "r" }, () => {
      withLogContext({ runId: "run" }, () => {
        expect(currentLogContext()).toEqual({ requestId: "r", runId: "run" })
      })
      expect(currentLogContext()).toEqual({ requestId: "r" })
    })
  })

  test("string fields and errors are redacted", () => {
    const logs = captureLogs()
    log.error("foundation.test.failed", {
      note: "lead jane@example.com",
      error: new Error('bad "jane@example.com"'),
    })
    logs.expectLogged("foundation.test.failed", { note: "lead [email]" })
    expect(JSON.stringify(logs.lines)).not.toContain("jane@example.com")
    logs.restore()
  })

  test("a thrown object is logged as such, without what it holds", () => {
    const logs = captureLogs()
    log.error("foundation.test.done", { error: { name: "Jordan Sample" } })
    logs.expectLogged("foundation.test.done", {
      error: { name: "NonError", message: "[object Object]" },
    })
  })

  test("fields can't overwrite the event, level or context", () => {
    const logs = captureLogs()
    withLogContext({ requestId: "real" }, () => {
      log.info("foundation.test.done", {
        event: "x",
        level: "error",
        requestId: "fake",
      })
    })
    logs.expectLogged("foundation.test.done", {
      level: "info",
      requestId: "real",
    })
    logs.restore()
  })

  test("debug lines are dropped unless debug is on", () => {
    const logs = captureLogs()
    log.debug("foundation.test.detail")
    expect(logs.lines).toEqual([])
    logs.restore()
  })

  test("debug lines are written when debug is on", () => {
    const logs = captureLogs()
    setLogDebug(true)
    log.debug("foundation.test.detail", { step: 2 })
    setLogDebug(false)
    logs.expectLogged("foundation.test.detail", { level: "debug", step: 2 })
  })

  test("nested values are kept to 3 levels and 20 items", () => {
    const logs = captureLogs()
    log.info("foundation.test.done", {
      at: new Date(0),
      list: Array.from({ length: 30 }, (_, i) => i),
      deep: { a: { b: { c: 1 } } },
    })
    const line = logs.expectLogged("foundation.test.done", {
      at: "1970-01-01T00:00:00.000Z",
      deep: { a: { b: "[nested]" } },
    })
    expect(line.list).toHaveLength(20)
  })

  test("fields named like secrets are masked, at any depth", () => {
    const logs = captureLogs()
    log.info("foundation.test.done", {
      password: "hunter2",
      authorization: "x",
      resendApiKey: "x",
      nested: { webhook_secret: "x", csrfToken: "x" },
      maxTokens: 5,
    })
    logs.expectLogged("foundation.test.done", {
      password: "[secret]",
      authorization: "[secret]",
      resendApiKey: "[secret]",
      nested: { webhook_secret: "[secret]", csrfToken: "[secret]" },
      maxTokens: 5,
    })
  })

  test("object keys are redacted too", () => {
    const logs = captureLogs()
    log.info("foundation.test.done", { byEmail: { "jane@example.com": 1 } })
    logs.expectLogged("foundation.test.done", { byEmail: { "[email]": 1 } })
  })

  test("a value that throws when read is logged as unreadable", () => {
    const logs = captureLogs()
    const getter = Object.defineProperty({}, "x", {
      enumerable: true,
      get: () => {
        throw new Error("no")
      },
    })
    const proxy = new Proxy(
      {},
      {
        ownKeys: () => {
          throw new Error("no")
        },
      }
    )
    log.info("foundation.test.done", { getter, proxy, ok: 1 })
    logs.expectLogged("foundation.test.done", {
      getter: { x: "[unreadable]" },
      proxy: "[unreadable]",
      ok: 1,
    })
  })

  test("a malformed event name is reported, not written", () => {
    const logs = captureLogs()
    log.info("NotAnEvent" as "a.b.c")
    logs.expectLogged("foundation.log.invalid-event", { level: "warn" })
    logs.restore()
  })
})

describe("redaction check on captured logs", () => {
  test("expectLogged fails when the event or a field differs", () => {
    const logs = captureLogs()
    log.info("foundation.test.done", { count: 3 })
    expect(() =>
      logs.expectLogged("foundation.test.done", { count: 4 })
    ).toThrow('no "foundation.test.done" line')
    expect(() => logs.expectLogged("foundation.test.other")).toThrow(
      "captured:"
    )
    logs.expectLogged("foundation.test.done", { count: expect.any(Number) })
    logs.expectLogged("foundation.test.done", {
      requestId: expect.not.stringContaining("x"),
    })
  })

  test.each([
    ["an email", { note: "jane@example.com" }],
    ["a token", { note: "Bearer abcdef123456" }],
    ["a query string", { url: "/verify?token=abc" }],
  ])("a line with %s fails it", (_, fields) => {
    expect(() =>
      assertRedacted([
        { level: "info", event: "a.b.c", module: "a", ...fields },
      ])
    ).toThrow("unredacted")
  })

  test("a clean line passes", () => {
    expect(() =>
      assertRedacted([
        { level: "info", event: "a.b.c", module: "a", path: "/api/x" },
      ])
    ).not.toThrow()
  })
})
