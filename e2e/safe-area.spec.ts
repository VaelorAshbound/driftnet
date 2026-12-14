import { expect, type Page, test } from "@playwright/test"

// DN-34: with Chrome's short-edges flag on, the installed app draws under
// the status bar, the camera and the gesture bar. The Xiaomi then reports
// these insets (docs/device-xiaomi-17-ultra.md); the page must keep its
// content clear of them. Chromium emulates them over CDP.
type Insets = { top: number; right: number; bottom: number; left: number }

// Measured with the camera on the left (landscape-primary), and the same
// phone turned the other way, so every side is checked.
const PHONES: Record<string, Insets> = {
  "camera left": { top: 48, right: 0, bottom: 20, left: 48 },
  "camera right": { top: 48, right: 48, bottom: 20, left: 0 },
}

async function setInsets(page: Page, insets: Insets) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets })
}

for (const path of ["/", "/dev/device"]) {
  for (const [phone, insets] of Object.entries(PHONES)) {
    test(`${path} keeps its content clear of the safe areas (${phone})`, async ({
      page,
    }) => {
      await setInsets(page, insets)
      await page.goto(path)
      const main = page.getByRole("main")
      await expect(main).toBeVisible()
      const box = await main.boundingBox()
      const width = page.viewportSize()?.width ?? 0
      expect(box?.y).toBeGreaterThanOrEqual(insets.top)
      expect(box?.x).toBeGreaterThanOrEqual(insets.left)
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
        width - insets.right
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
      expect(room).toBeGreaterThanOrEqual(insets.bottom - 0.5)
    })
  }
}

// Without insets the browser's 8px body margin stays, and like any margin
// it merges with the heading's own: the heading starts at its own margin,
// not 8px below it. (Padding there added 8px at the top and bottom.)
test("without insets the page keeps the browser's usual edges", async ({
  page,
}) => {
  await page.goto("/")
  const heading = page.getByRole("heading", { level: 1 })
  const box = await heading.boundingBox()
  const ownMargin = await heading.evaluate((h) =>
    parseFloat(getComputedStyle(h).marginTop)
  )
  expect(box?.x).toBe(8)
  expect(box?.y).toBeCloseTo(ownMargin, 1)
})
