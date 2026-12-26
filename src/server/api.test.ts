import { noJobs, noMail } from "#test/support/context.ts"
import { os } from "@orpc/server"
import { describe, expect, test } from "vite-plus/test"
import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import { captureLogs } from "#test/support/logs.ts"
import { apiErrorHandler, createApi } from "./api"

const askAuth = async () => Response.json({})
const readSession = async () => ({ cookies: [] })
const pingDatabase = async () => undefined
const db = undefined as never
const mailer = noMail
const api = createApi({
  hashKey: () => undefined,
  db,
  pingDatabase,
  askAuth,
  readSession,
  mailer,
  jobs: noJobs,
})
const allow = { limit: async () => ({ success: true }) }
const env = { HEALTH_LIMITER: allow, PUSH_SPIKE_LIMITER: allow }

describe("/api", () => {
  test("GET /api/health answers 200 with status ok", async () => {
    const response = await api.request("/api/health", {}, env)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: "ok" })
  })

  test("POST /api/spike/push is mounted, and closed without its secret", async () => {
    const response = await api.request(
      "/api/spike/push",
      { method: "POST" },
      env
    )
    expect(response.status).toBe(404)
    expect(response.headers.get("cache-control")).toBe("no-store")
  })

  test("an unknown /api path answers 404 in the shared error shape", async () => {
    const response = await api.request("/api/nope")
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({
      error: { code: "NOT_FOUND", message: "No such API route." },
    })
  })
})

describe("/api/rpc", () => {
  let runs = 0
  const withProcedure = createApi({
    hashKey: () => undefined,
    db,
    askAuth,
    readSession,
    mailer,
    jobs: noJobs,
    pingDatabase,
    router: {
      leads: { count: os.route({ method: "GET" }).handler(() => ++runs) },
    },
  })
  const call = (path: string) =>
    withProcedure.request(path, { method: "POST" }, env)

  test("runs a module's procedure", async () => {
    const logs = captureLogs()
    const response = await call("/api/rpc/leads/count")
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ json: runs })
    expect(runs).toBe(1)
    logs.expectLogged("foundation.rpc.completed", { procedure: "leads.count" })
  })

  test.each(["GET", "HEAD", "PUT", "PATCH", "DELETE", "OPTIONS"])(
    "%s runs nothing, not even a procedure that asks for GET",
    async (method) => {
      const path = "/api/rpc/leads/count"
      const before = runs
      const response = await withProcedure.request(path, { method }, env)
      expect(response.status).toBe(404)
      expect(runs).toBe(before)
    }
  )

  test.each(["/api/rpc/leads/nope", "/api/rpc/leads", "/api/rpc"])(
    "%s is no procedure: the API's own 404",
    async (path) => {
      const response = await call(path)
      expect(response.status).toBe(404)
      expect(await response.json()).toEqual({
        error: { code: "NOT_FOUND", message: "No such API route." },
      })
    }
  )
})

describe("apiErrorHandler", () => {
  const app = new Hono()
    .get("/boom", () => {
      throw new Error("boom")
    })
    .get("/teapot", () => {
      throw new HTTPException(418, { message: "short and stout" })
    })
    .onError(apiErrorHandler)

  test("a bug is rethrown to the Worker entry, which logs it once", async () => {
    await expect(async () => app.request("/boom")).rejects.toThrow("boom")
  })

  test("an HTTPException keeps its own response", async () => {
    const response = await app.request("/teapot")
    expect(response.status).toBe(418)
  })
})
