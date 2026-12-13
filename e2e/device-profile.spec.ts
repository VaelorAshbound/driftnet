import { expect, test } from "@playwright/test"

// DN-7: each project's page sees the screen its profile declares, so the
// xiaomi-17-ultra project really runs at the owner's measured size.
test("the page sees the project's screen", async ({ page }, testInfo) => {
  const use = testInfo.project.use
  await page.goto("/")
  const seen = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: window.devicePixelRatio,
    screen: { width: screen.width, height: screen.height },
    userAgent: navigator.userAgent,
    coarse: matchMedia("(pointer: coarse)").matches,
  }))
  expect({ width: seen.width, height: seen.height }).toEqual(use.viewport)
  expect(seen.dpr).toBe(use.deviceScaleFactor)
  expect(seen.screen).toEqual(use.screen ?? use.viewport)
  expect(seen.userAgent).toBe(use.userAgent)
  expect(seen.coarse).toBe(use.hasTouch === true)
})
