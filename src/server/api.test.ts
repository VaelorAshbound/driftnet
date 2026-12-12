import { describe, expect, test } from "vite-plus/test"
import { api } from "./api"

describe("/api", () => {
  test("GET /api/health answers 200 with status ok", async () => {
    const response = await api.request("/api/health")
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: "ok" })
  })

  test("an unknown /api path answers 404 in the shared error shape", async () => {
    const response = await api.request("/api/nope")
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({
      error: { code: "NOT_FOUND", message: "No such API route." },
    })
  })
})
