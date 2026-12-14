import { expect, type Page, test } from "@playwright/test"

// DN-34: with Chrome's short-edges flag on, the installed app draws under
// the status bar, the camera and the gesture bar. The Xiaomi then reports
// these insets (docs/device-xiaomi-17-ultra.md); the page must keep its
// content clear of them. Chromium emulates them over CDP.
const PHONE = { top: 48, right: 0, bottom: 20, left: 48 }

async function setInsets(page: Page, insets: typeof PHONE) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets })
}

for (const path of ["/", "/dev/device"]) {
  test(`${path} keeps its content clear of the phone's safe areas`, async ({
    page,
  }) => {
    await setInsets(page, PHONE)
    await page.goto(path)
    const heading = page.getByRole("heading", { level: 1 })
    await expect(heading).toBeVisible()
    const box = await heading.boundingBox()
    expect(box?.y).toBeGreaterThanOrEqual(PHONE.top)
    expect(box?.x).toBeGreaterThanOrEqual(PHONE.left)

    // The end of a page longer than the screen stays above the gesture bar
    // when scrolled to the bottom. These pages are short, so add a tall
    // block at the end.
    const room = await page.evaluate(() => {
      const block = document.createElement("div")
      block.style.height = "200vh"
      document.body.appendChild(block)
      window.scrollTo(0, document.documentElement.scrollHeight)
      return innerHeight - block.getBoundingClientRect().bottom
    })
    // Scrolling lands on whole device pixels: allow half a CSS pixel.
    expect(room).toBeGreaterThanOrEqual(PHONE.bottom - 0.5)
  })
}

test("without insets the page keeps its usual 8 px edge", async ({ page }) => {
  await page.goto("/")
  const box = await page.getByRole("heading", { level: 1 }).boundingBox()
  expect(box?.x).toBe(8)
})
