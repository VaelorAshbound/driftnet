import { expect, test, type APIRequestContext } from "@playwright/test"
import { SECURITY_HEADERS } from "../src/server/security-headers"

// DN-6 acceptance, in workerd: the header list is on every answer, whether
// the Worker made it (a page, /api, a 404) or it is a static file served
// with public/_headers. Header names come back in lower case.
const expected = Object.fromEntries(
  Object.entries(SECURITY_HEADERS).map(([name, value]) => [
    name.toLowerCase(),
    value,
  ])
)

async function headersOf(request: APIRequestContext, path: string) {
  const res = await request.get(path)
  const sent = res.headers()
  return {
    status: res.status(),
    list: Object.fromEntries(Object.keys(expected).map((n) => [n, sent[n]])),
  }
}

test("the Worker's answers carry the list", async ({ request }) => {
  for (const path of ["/", "/api/health", "/api/nope", "/no-such-page"]) {
    expect((await headersOf(request, path)).list, path).toEqual(expected)
  }
})

test("the database health check is the owner's: a 404 without the token", async ({
  request,
}) => {
  const res = await request.get("/api/health/db")
  expect(res.status()).toBe(404)
  expect(await res.json()).toEqual({
    error: { code: "NOT_FOUND", message: "No such API route." },
  })
})

test("static files carry the list too", async ({ request, page }) => {
  const robots = await headersOf(request, "/robots.txt")
  expect(robots.status).toBe(200)
  expect(robots.list).toEqual(expected)

  await page.goto("/")
  const script = await page
    .locator('script[type="module"][src^="/assets/"]')
    .first()
    .getAttribute("src")
  expect(script).toBeTruthy()
  const asset = await headersOf(request, script ?? "")
  expect(asset.status).toBe(200)
  expect(asset.list).toEqual(expected)
})

test("hashed /assets/ files are cached for a year, others revalidate", async ({
  request,
  page,
}) => {
  await page.goto("/")
  const script = await page
    .locator('script[type="module"][src^="/assets/"]')
    .first()
    .getAttribute("src")
  const asset = await request.get(script ?? "")
  expect(asset.headers()["cache-control"]).toBe(
    "public, max-age=31536000, immutable"
  )
  // Not fingerprinted: a change must show at once.
  const robots = await request.get("/robots.txt")
  expect(robots.headers()["cache-control"]).toBe(
    "public, max-age=0, must-revalidate"
  )
})

test("robots.txt keeps every crawler out", async ({ request }) => {
  const res = await request.get("/robots.txt")
  expect(await res.text()).toBe("User-agent: *\nDisallow: /\n")
})
