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

// DN-9: the push spike route, in workerd with its rate-limit binding: no
// token (and no secret here), the API's 404 and nothing else.
test("the push spike route is the owner's: a 404 without the token", async ({
  request,
}) => {
  const res = await request.post("/api/spike/push", {
    data: { subscription: {} },
  })
  expect(res.status()).toBe(404)
  expect(res.headers()["cache-control"]).toBe("no-store")
  expect(await res.json()).toEqual({
    error: { code: "NOT_FOUND", message: "No such API route." },
  })
  const sent = res.headers()
  expect(
    Object.fromEntries(Object.keys(expected).map((n) => [n, sent[n]]))
  ).toEqual(expected)
})

test("static files carry the list too", async ({ request, page }) => {
  const robots = await headersOf(request, "/robots.txt")
  expect(robots.status).toBe(200)
  expect(robots.list).toEqual(expected)
  const icon = await headersOf(request, "/favicon.svg")
  expect(icon.status).toBe(200)
  expect(icon.list).toEqual(expected)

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
  const icon = await request.get("/favicon.svg")
  expect(icon.headers()["cache-control"]).toBe(
    "public, max-age=0, must-revalidate"
  )
})

// Without the link the browser asks for /favicon.ico and logs the 404
// (Lighthouse Best Practices). nosniff drops an icon of another type.
test("every page links the SVG icon, served as one", async ({
  request,
  page,
}) => {
  for (const path of ["/", "/no-such-page"]) {
    await page.goto(path)
    await expect(page.locator('link[rel="icon"]'), path).toHaveAttribute(
      "href",
      "/favicon.svg"
    )
  }
  const icon = await request.get("/favicon.svg")
  expect(icon.headers()["content-type"]).toBe("image/svg+xml")
})

test("robots.txt keeps every crawler out", async ({ request }) => {
  const res = await request.get("/robots.txt")
  expect(await res.text()).toBe("User-agent: *\nDisallow: /\n")
})
