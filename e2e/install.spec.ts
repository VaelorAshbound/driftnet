import { chromium, expect, test } from "@playwright/test"

// DN-10: Chromium's own install criteria, asked through the DevTools
// Protocol. Lighthouse 12+ has no PWA category any more (ADR 0002).

test("Chromium finds nothing that blocks install", async ({ baseURL }) => {
  // Not the test's own page: the default headless browser (headless shell)
  // skips the install checks and always answers "no errors", and a normal
  // test context is incognito, which blocks install by itself. So: full
  // Chromium, new headless mode, with a profile on disk.
  const context = await chromium.launchPersistentContext(
    test.info().outputPath("profile"),
    { channel: "chromium", baseURL }
  )
  try {
    const page = await context.newPage()
    await page.goto("/")
    await page.evaluate(() => navigator.serviceWorker.ready)
    const cdp = await context.newCDPSession(page)
    const manifest = await cdp.send("Page.getAppManifest")
    expect(manifest.url).toBe(new URL("/manifest.webmanifest", page.url()).href)
    expect(manifest.errors).toEqual([])
    const { installabilityErrors } = await cdp.send(
      "Page.getInstallabilityErrors"
    )
    expect(installabilityErrors).toEqual([])
  } finally {
    await context.close()
  }
})

test("the manifest's icons are served at their stated sizes", async ({
  page,
  request,
}) => {
  await page.goto("/")
  const href = await page.locator('link[rel="manifest"]').getAttribute("href")
  const res = await request.get(href ?? "")
  expect(res.headers()["content-type"]).toMatch(/manifest\+json/)
  const manifest = (await res.json()) as {
    icons: { src: string; sizes: string; type: string }[]
  }
  expect(manifest.icons.length).toBeGreaterThan(0)
  for (const icon of manifest.icons) {
    const png = await request.get(icon.src)
    expect(png.status(), icon.src).toBe(200)
    expect(png.headers()["content-type"], icon.src).toBe(icon.type)
    const bytes = await png.body()
    // A PNG's width and height are the IHDR chunk's first two numbers.
    const size = `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`
    expect(size, icon.src).toBe(icon.sizes)
  }
})

test("the browser bar takes the theme color, light and dark", async ({
  page,
}) => {
  await page.goto("/")
  const metas = await page
    .locator('meta[name="theme-color"]')
    .evaluateAll((els) =>
      els.map((el) => [el.getAttribute("media"), el.getAttribute("content")])
    )
  expect(metas).toEqual([
    ["(prefers-color-scheme: light)", expect.stringMatching(/^#[0-9a-f]{6}$/)],
    ["(prefers-color-scheme: dark)", expect.stringMatching(/^#[0-9a-f]{6}$/)],
  ])
})
