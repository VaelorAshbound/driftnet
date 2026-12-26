import { noJobs, noMail } from "#test/support/context.ts"
import { describe, expect, test } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { createApi } from "./api"
import type { Limiter } from "./rate-limit"

const api = createApi({
  hashKey: () => undefined,
  db: undefined as never,
  pingDatabase: async () => undefined,
  askAuth: async () => Response.json({}),
  readSession: async () => ({ cookies: [] }),
  mailer: noMail,
  jobs: noJobs,
})

const allow: Limiter = { limit: async () => ({ success: true }) }
const deny: Limiter = { limit: async () => ({ success: false }) }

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
      level: "warn",
      kind: "error",
      route: "/leads",
      message: "failed for [email]",
      source: "https://app.example.test/assets/index-abc.js?[query]",
      line: 10,
    })
  })

  test("logs a service worker that fails to install (DN-10)", async () => {
    const logs = captureLogs()
    const res = await post({
      kind: "serviceworker",
      message: "Service worker install failed",
      route: "/",
    })
    expect(res.status).toBe(204)
    logs.expectLogged("client.error.reported", {
      level: "warn",
      kind: "serviceworker",
      message: "Service worker install failed",
      route: "/",
    })
  })

  test("logs the route whose screen failed (DN-14)", async () => {
    const logs = captureLogs()
    const res = await post({ ...report, routeId: "/_app/more/jobs" })
    expect(res.status).toBe(204)
    logs.expectLogged("client.error.reported", { routeId: "/_app/more/jobs" })
    expect((await post({ ...report, routeId: "x".repeat(501) })).status).toBe(
      422
    )
  })

  test("keeps a message up to its first quote and only stack frames", async () => {
    const logs = captureLogs()
    await post({
      ...report,
      message: `Unexpected token 'J', "Jane Smith, +44 7700 900123" is not JSON`,
      stack: "SyntaxError: Jane Smith\n    at f (https://a.test/a.js:1:2)",
    })
    logs.expectLogged("client.error.reported", {
      message: "Unexpected token",
      stack: "at f (https://a.test/a.js:1:2)",
    })
    expect(JSON.stringify(logs.lines)).not.toContain("Jane")
  })

  test("a report with no stack frames logs no stack", async () => {
    const logs = captureLogs()
    await post({ ...report, stack: "just text" })
    logs.expectLogged("client.error.reported", {
      stack: undefined,
    })
  })

  test.each([
    ["2001:db8:1:2:aaaa::1", "2001:db8:1:2::/64"],
    ["2001:db8:1:2:bbbb::9", "2001:db8:1:2::/64"],
    ["2001:0DB8:0001:0002:0:0:0:1", "2001:db8:1:2::/64"],
    ["::1", "0:0:0:0::/64"],
    ["203.0.113.7", "203.0.113.7"],
    [undefined, "unknown"],
  ])("limits %s under the key %s", async (ip, key) => {
    const keys: string[] = []
    const spy: Limiter = {
      limit: async (o: { key: string }) => {
        keys.push(o.key)
        return { success: true }
      },
    }
    await post(report, ip ? { "cf-connecting-ip": ip } : {}, spy)
    expect(keys).toEqual([key])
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

  test.each([["application/jsonx"], ["application/json-patch+json"], [""]])(
    "rejects the content type %j: only JSON itself",
    async (type) => {
      expect((await post(report, { "content-type": type })).status).toBe(415)
    }
  )

  test("accepts JSON with parameters, in any case", async () => {
    const type = "Application/JSON; charset=utf-8"
    expect((await post(report, { "content-type": type })).status).toBe(204)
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
