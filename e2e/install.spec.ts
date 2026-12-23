import { chromium, expect, test } from "@playwright/test"
import { COLORS } from "../scripts/lib/icons.ts"
import { THEME_COLOR } from "../src/lib/brand.ts"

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
    // A precondition here, not an install rule (Chromium no longer needs a
    // worker to install): the page is fully set up.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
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
    ["(prefers-color-scheme: light)", THEME_COLOR.light],
    ["(prefers-color-scheme: dark)", THEME_COLOR.dark],
  ])
})

const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(", ")})`

test("the page takes the theme color, as the splash and status bar do", async ({
  page,
}) => {
  // The page's --background and --foreground tokens (src/styles/app.css,
  // DN-13) follow the scheme, as the status bar and the splash do.
  const colors = async (colorScheme: "light" | "dark") => {
    await page.emulateMedia({ colorScheme })
    await page.goto("/")
    return page.evaluate(() => ({
      page: getComputedStyle(document.documentElement).backgroundColor,
      text: getComputedStyle(document.body).color,
    }))
  }
  expect(await colors("dark")).toEqual({
    page: rgb(THEME_COLOR.dark),
    text: rgb("#f6f6f8"),
  })
  expect(await colors("light")).toEqual({
    page: rgb(THEME_COLOR.light),
    text: rgb("#111216"),
  })
})

// What the launcher may cut away, as a share of the width from the center.
// Maskable: the spec's safe zone, a circle of 80% of the width. Monochrome
// (themed icons): Android's adaptive-icon safe zone, 66 of 108 dp.
const SAFE_REACH = { maskable: 0.4, monochrome: 33 / 108 }

type Purpose = keyof typeof SAFE_REACH

/** In the page: how far the mark reaches from the center (share of the
 * width), the lowest and highest alpha, and the mark's colors. */
async function measure({
  src,
  purpose,
  ground,
}: {
  src: string
  purpose: Purpose
  ground: string
}) {
  const bitmap = await createImageBitmap(await (await fetch(src)).blob())
  const { width: w, height: h } = bitmap
  const ctx = new OffscreenCanvas(w, h).getContext("2d")
  if (!ctx) throw new Error("no 2d canvas")
  ctx.drawImage(bitmap, 0, 0)
  const d = ctx.getImageData(0, 0, w, h).data
  const light = (from: number, bytes: Uint8ClampedArray) => {
    const [r = 0, g = 0, b = 0] = bytes
      .slice(from, from + 3)
      .map((c) =>
        c <= 10 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4
      )
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, 1, 1)
  const brightest = light(0, ctx.getImageData(0, 0, 1, 1).data)
  let reach = 0
  let minAlpha = 255
  let maxAlpha = 0
  const colors = new Set<string>()
  for (let i = 0; i < d.length; i += 4) {
    const alpha = d[i + 3] ?? 0
    minAlpha = Math.min(minAlpha, alpha)
    maxAlpha = Math.max(maxAlpha, alpha)
    // Maskable: what stands out by 3:1 from the brightest colour of the
    // ground, which is a gradient (DN-42); the mark's glow may be cut.
    // Monochrome: anything drawn at all.
    const isMark =
      purpose === "maskable"
        ? (light(i, d) + 0.05) / (brightest + 0.05) >= 3
        : alpha > 0
    if (!isMark) continue
    colors.add(d.slice(i, i + 3).join())
    const x = ((i / 4) % w) + 0.5 - w / 2
    const y = Math.floor(i / 4 / w) + 0.5 - h / 2
    reach = Math.max(reach, Math.hypot(x, y) / w)
  }
  return { reach, minAlpha, maxAlpha, colors: [...colors] }
}

test("maskable and monochrome icons keep the mark in the safe zone", async ({
  page,
  request,
}) => {
  await page.goto("/")
  const { icons } = (await (
    await request.get("/manifest.webmanifest")
  ).json()) as { icons: { src: string; purpose: string }[] }
  const cut = icons.filter(
    (i): i is { src: string; purpose: Purpose } => i.purpose in SAFE_REACH
  )
  expect(cut.map((i) => i.purpose).sort()).toEqual([
    "maskable",
    "maskable",
    "monochrome",
  ])
  for (const { src, purpose } of cut) {
    const icon = await page.evaluate(measure, {
      src,
      purpose,
      ground: COLORS.ground[0][1],
    })
    expect(icon.reach, src).toBeGreaterThan(0)
    expect(icon.reach, src).toBeLessThan(SAFE_REACH[purpose])
    if (purpose === "maskable") {
      // Full bleed: the launcher's shape must never show a hole.
      expect(icon.minAlpha, src).toBe(255)
    } else {
      // Android keeps only the alpha channel: the mark itself must be fully
      // opaque. Its echo is fainter on purpose (DN-42).
      expect(icon.maxAlpha, src).toBe(255)
      expect(icon.colors, src).toEqual(["255,255,255"])
    }
  }
})
