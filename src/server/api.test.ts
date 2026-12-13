import { describe, expect, test } from "vite-plus/test"
import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import { apiErrorHandler, createApi } from "./api"

const api = createApi({ pingDatabase: async () => undefined })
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
