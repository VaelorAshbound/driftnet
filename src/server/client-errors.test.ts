import { describe, expect, test } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { api } from "./api"

const allow = { limit: async () => ({ success: true }) }
const deny = { limit: async () => ({ success: false }) }

const report = {
  kind: "error",
  message: "Cannot read properties of undefined (reading 'x')",
  route: "/leads",
  source: "https://app.example.test/assets/index-abc.js?v=1",
  line: 10,
  column: 5,
  stack: "TypeError: boom\n    at f (https://app.example.test/assets/a.js:1:2)",
}

function post(
  body: unknown,
  headers: Record<string, string> = {},
  limiter = allow
) {
  return api.request(
    "/api/client-errors",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "sec-fetch-site": "same-origin",
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    },
    { CLIENT_ERRORS_LIMITER: limiter }
  )
}

describe("POST /api/client-errors", () => {
  test("logs client.error.reported, redacted, and answers 204", async () => {
    const logs = captureLogs()
    const res = await post({
      ...report,
      message: "failed for jane@example.com",
    })
    expect(res.status).toBe(204)
    logs.expectLogged("client.error.reported", {
      level: "error",
      kind: "error",
      route: "/leads",
      message: "failed for [email]",
      source: "https://app.example.test/assets/index-abc.js?[query]",
      line: 10,
    })
  })

  test("rejects fields outside the report (no lead data)", async () => {
    const res = await post({ ...report, leadEmail: "jane@example.com" })
    expect(res.status).toBe(422)
    expect(await res.json()).toMatchObject({
      error: { code: "VALIDATION_FAILED" },
    })
  })

  test("rejects a body that isn't JSON", async () => {
    const res = await post("not json")
    expect(res.status).toBe(422)
  })

  test("rejects cross-site and non-JSON posts", async () => {
    expect(
      (await post(report, { "sec-fetch-site": "cross-site" })).status
    ).toBe(403)
    expect((await post(report, { "content-type": "text/plain" })).status).toBe(
      415
    )
  })

  test("rejects a body over 16 kB", async () => {
    const res = await post({ ...report, stack: "x".repeat(17_000) })
    expect(res.status).toBe(413)
  })

  test("answers 429 with retryAfterSeconds when over the limit", async () => {
    const logs = captureLogs()
    const res = await post(report, {}, deny)
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({
      error: {
        code: "RATE_LIMITED",
        message: "Too many error reports.",
        data: { retryAfterSeconds: 60 },
      },
    })
    logs.expectLogged("client.error.rate-limited", { level: "warn" })
  })
})
