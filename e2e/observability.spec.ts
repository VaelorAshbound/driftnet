import { expect, test } from "@playwright/test"
import { expectServerLogged } from "./support/server-log"

// DN-20 acceptance, in workerd: every response carries x-request-id and the
// request's log line carries the same id; a thrown browser error reaches
// /api/client-errors and is logged as client.error.reported.

test("pages and API answers carry x-request-id, logged with the same id", async ({
  request,
}) => {
  for (const path of ["/", "/api/health", "/api/nope"]) {
    const res = await request.get(path)
    const requestId = res.headers()["x-request-id"] ?? ""
    expect(requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/)
    await expectServerLogged("foundation.request.completed", requestId, [
      `path: '${path}'`,
      `status: ${res.status()}`,
    ])
  }
})

test("a thrown browser error is reported and logged redacted", async ({
  page,
}) => {
  await page.goto("/")
  await page.waitForLoadState("networkidle")
  // Throw until the reporter (installed after hydration) sends one.
  let report = null as Awaited<ReturnType<typeof page.waitForResponse>> | null
  for (let attempt = 0; attempt < 5 && !report; attempt += 1) {
    const waiting = page
      .waitForResponse((r) => r.url().endsWith("/api/client-errors"), {
        timeout: 2000,
      })
      .catch(() => null)
    await page.evaluate((n) => {
      setTimeout(() => {
        throw new Error(`e2e boom ${n} for jane@example.com`)
      }, 0)
    }, attempt)
    report = await waiting
  }
  expect(report?.status()).toBe(204)
  const requestId = report?.headers()["x-request-id"] ?? ""
  const line = await expectServerLogged("client.error.reported", requestId, [
    "entryPoint: 'client'",
    "kind: 'error'",
    "route: '/'",
  ])
  expect(line).toContain("[email]")
  expect(line).not.toContain("jane@example.com")
})
