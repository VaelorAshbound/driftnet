import { expect, type Page, test } from "@playwright/test"

// DN-34: with Chrome's short-edges flag on, the installed app draws under
// the status bar, the camera and the gesture bar. The Xiaomi then reports
// these insets (docs/device-xiaomi-17-ultra.md); the page must keep its
// content clear of them. Chromium emulates them over CDP.
type Insets = { top: number; right: number; bottom: number; left: number }

// Measured with the camera on the left (landscape-primary), the same
// phone turned the other way so every side is checked, and no insets.
const PHONES: Record<string, Insets> = {
  "camera left": { top: 48, right: 0, bottom: 20, left: 48 },
  "camera right": { top: 48, right: 48, bottom: 20, left: 0 },
  "no insets": { top: 0, right: 0, bottom: 0, left: 0 },
}

async function setInsets(page: Page, insets: Insets) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets })
}

/** Where each edge belongs: the inset, or the browser's usual 8px. */
const edge = (inset: number) => Math.max(8, inset)

// The pages outside the app's frame. The frame's own edges: shell.spec.ts.
for (const path of ["/spike/push", "/dev/device"]) {
  for (const [phone, insets] of Object.entries(PHONES)) {
    test(`${path} sits exactly at the safe areas (${phone})`, async ({
      page,
    }) => {
      await setInsets(page, insets)
      await page.goto(path)
      const main = page.getByRole("main")
      await expect(main).toBeVisible()
      const box = await main.boundingBox()
      const width = page.viewportSize()?.width ?? 0
      // The heading's own top margin merges with the body's (see below).
      const headingMargin = await page
        .getByRole("heading", { level: 1 })
        .evaluate((h) => parseFloat(getComputedStyle(h).marginTop))
      expect(box?.y).toBeCloseTo(Math.max(edge(insets.top), headingMargin), 0)
      expect(box?.x).toBeCloseTo(edge(insets.left), 0)
      expect(width - (box?.x ?? 0) - (box?.width ?? 0)).toBeCloseTo(
        edge(insets.right),
        0
      )

      // The end of a page longer than the screen stays above the gesture
      // bar when scrolled to the bottom. These pages are short, so add a
      // tall block at the end.
      const room = await page.evaluate(() => {
        const block = document.createElement("div")
        block.style.height = "200vh"
        document.body.appendChild(block)
        window.scrollTo(0, document.documentElement.scrollHeight)
        return innerHeight - block.getBoundingClientRect().bottom
      })
      // Scrolling lands on whole device pixels: allow half a CSS pixel.
      expect(Math.abs(room - edge(insets.bottom))).toBeLessThanOrEqual(0.5)
    })
  }
}

// The phone reports insets only to a page that asks to cover the whole
// screen; the CDP override above applies them either way, so pin the ask.
test("the page asks to cover the whole screen", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    "content",
    /viewport-fit=cover/
  )
})

// Without insets the browser's 8px body margin stays, and like any margin
// it merges with the heading's own: the heading starts at its own margin,
// not 8px below it. (Padding there added 8px at the top and bottom.)
test("without insets the page keeps the browser's usual edges", async ({
  page,
}) => {
  await page.goto("/dev/device")
  await page.waitForLoadState("networkidle")
  // A plain heading at the top of the page, with a margin of its own.
  await page.evaluate(() => {
    const plain = document.createElement("h1")
    plain.textContent = "Plain"
    plain.style.marginTop = "24px"
    document.body.replaceChildren(plain)
  })
  const heading = page.getByRole("heading", { level: 1 })
  const box = await heading.boundingBox()
  const ownMargin = await heading.evaluate((h) =>
    parseFloat(getComputedStyle(h).marginTop)
  )
  expect(box?.x).toBe(8)
  expect(box?.y).toBeCloseTo(ownMargin, 1)
})
