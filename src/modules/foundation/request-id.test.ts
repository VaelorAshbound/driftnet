import { describe, expect, test } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { timestampOf } from "#/lib/uuidv7.ts"
import { currentLogContext, log } from "./log.ts"
import { handleWithRequestContext } from "./request-id.ts"

const req = (path: string, init?: RequestInit) =>
  new Request(`https://app.example.test${path}`, init)

describe("handleWithRequestContext", () => {
  test("returns x-request-id and logs the request with it", async () => {
    const logs = captureLogs()
    const res = await handleWithRequestContext(
      req("/api/health?token=abc", {
        headers: { "cf-ray": "8f1e2d3c4b5a6978-IAD" },
      }),
      () => {
        log.info("foundation.test.inside")
        return new Response("ok")
      }
    )
    const requestId = res.headers.get("x-request-id") ?? ""
    expect(Math.abs(timestampOf(requestId) - Date.now())).toBeLessThan(5000)
    logs.expectLogged("foundation.test.inside", {
      requestId,
      cfRay: "8f1e2d3c4b5a6978-IAD",
      entryPoint: "http",
    })
    const done = logs.expectLogged("foundation.request.completed", {
      requestId,
      method: "GET",
      path: "/api/health",
      status: 200,
      level: "info",
    })
    expect(done.durationMs).toBeTypeOf("number")
  })

  test("ignores a request id sent by the client", async () => {
    const res = await handleWithRequestContext(
      req("/", { headers: { "x-request-id": "forged" } }),
      () => new Response("ok")
    )
    expect(res.headers.get("x-request-id")).not.toBe("forged")
  })

  test("server functions are their own entry point", async () => {
    let seen = {}
    await handleWithRequestContext(
      req("/_serverFn/abc", { method: "POST" }),
      () => {
        seen = currentLogContext()
        return new Response("ok")
      }
    )
    expect(seen).toMatchObject({ entryPoint: "server-fn" })
  })

  test("a 5xx response logs at error level", async () => {
    const logs = captureLogs()
    await handleWithRequestContext(
      req("/x"),
      () => new Response("no", { status: 503 })
    )
    logs.expectLogged("foundation.request.completed", {
      status: 503,
      level: "error",
    })
  })

  test("a thrown error becomes a logged INTERNAL 500 with the id", async () => {
    const logs = captureLogs()
    const res = await handleWithRequestContext(req("/x"), () => {
      throw new Error('db said "jane@example.com" is bad')
    })
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({
      error: { code: "INTERNAL", message: "Something went wrong." },
    })
    const requestId = res.headers.get("x-request-id")
    logs.expectLogged("foundation.request.failed", {
      requestId,
      level: "error",
      error: expect.objectContaining({ message: "db said" }),
    })
  })

  test("immutable responses (from fetch) still get the header", async () => {
    const frozen = Response.redirect("https://app.example.test/next", 302)
    const res = await handleWithRequestContext(req("/old"), () => frozen)
    expect(res.status).toBe(302)
    expect(res.headers.get("x-request-id")).toBeTruthy()
  })
})
