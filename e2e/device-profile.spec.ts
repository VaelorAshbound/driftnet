import { expect, test } from "@playwright/test"

// DN-7: each project's page sees the screen its profile declares.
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

// The numbers themselves, written here and not imported from e2e/devices.ts,
// so a wrong or dropped profile fails. Phone: docs/device-xiaomi-17-ultra.md.
// Desktop: Playwright's "Desktop Chrome". A new project needs its row.
const EXPECTED: Record<string, Record<string, unknown>> = {
  chromium: {
    width: 1280,
    height: 720,
    dpr: 1,
    screen: { width: 1920, height: 1080 },
    coarse: false,
  },
  "xiaomi-17-ultra": {
    width: 400,
    height: 697,
    dpr: 3,
    screen: { width: 400, height: 870 },
    coarse: true,
    mobileUa: true,
  },
}

test("each project runs at its measured screen", async ({ page }, testInfo) => {
  const want = EXPECTED[testInfo.project.name]
  expect(want, `no expected screen for ${testInfo.project.name}`).toBeDefined()
  await page.goto("/")
  const seen = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: window.devicePixelRatio,
    screen: { width: screen.width, height: screen.height },
    coarse: matchMedia("(pointer: coarse)").matches,
    mobileUa: /Android .*Chrome\/158\..* Mobile/.test(navigator.userAgent),
  }))
  expect(seen).toMatchObject(want ?? {})
})

// A project that disappears from playwright.config.ts would never run the
// test above, so its loss is checked here: the config and EXPECTED agree.
test("every expected project exists in the config", () => {
  const projects = test
    .info()
    .config.projects.map((p) => p.name)
    .sort()
  expect(projects).toEqual(Object.keys(EXPECTED).sort())
})
