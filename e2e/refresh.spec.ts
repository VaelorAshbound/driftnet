import { expect, type Page, test } from "@playwright/test"
import { open } from "./screens"

// DN-14 T7c: the app's own pull to refresh (docs/design/screens.md,
// Everywhere), with real touches on the built Worker. A new version and a
// missing connection: update.spec.ts.
test.use({ hasTouch: true, viewport: { width: 400, height: 600 } })

type Spot = { x: number; y: number }

/** Fingers on the screen, through Chrome's DevTools protocol. */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at: Spot[]) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: at.map((spot, id) => ({ ...spot, id })),
    })
  return {
    send,
    /** One finger down at `from`, moved by this much, and still there. */
    async drag(from: Spot, by: Spot) {
      await send("touchStart", [from])
      for (let step = 1; step <= 10; step++) {
        const part = step / 10
        await send("touchMove", [
          { x: from.x + by.x * part, y: from.y + by.y * part },
        ])
        await page.waitForTimeout(16)
      }
    },
    lift: () => send("touchEnd", []),
  }
}

const named = (page: Page) =>
  page.getByRole("button", { name: "Refresh", exact: true })
/** The one that comes with the finger, not the ones to tap (More, menu). */
const circle = (page: Page) =>
  named(page).and(page.locator("[data-slot=refresh]"))
/** What it says to a screen reader. */
const says = (page: Page) => page.locator("[data-slot=refresh-says]")
const place = async (page: Page) => (await circle(page).boundingBox())?.y ?? NaN

/** The service worker is what says whether there is a new version. */
async function ready(page: Page, path: string) {
  await open(page, path)
  await page.evaluate(() => navigator.serviceWorker.ready)
}

const MIDDLE = { x: 200, y: 200 }

test("pulled down it comes to its place, refreshes, says so and goes", async ({
  page,
}) => {
  await ready(page, "/leads")
  const away = await place(page)
  expect(away).toBeLessThan(-48)
  const hand = await fingers(page)
  await hand.drag(MIDDLE, { x: 10, y: 220 })
  // In its place, in the middle, and ready to be let go.
  const box = await circle(page).boundingBox()
  expect(box?.y).toBeGreaterThanOrEqual(12)
  expect(box?.y).toBeLessThan(110)
  expect((box?.x ?? 0) + (box?.width ?? 0) / 2).toBeCloseTo(200, 0)
  await expect(circle(page)).toHaveAttribute("data-armed", "")
  await hand.lift()
  await expect(says(page)).toHaveText("Refreshing…")
  await expect(says(page)).toHaveText("Up to date")
  await expect.poll(() => place(page)).toBe(away)
  await expect(page).toHaveURL("/leads")
})

test("let go too soon, it goes back and nothing happens", async ({ page }) => {
  await ready(page, "/more")
  const away = await place(page)
  const hand = await fingers(page)
  await hand.drag(MIDDLE, { x: 0, y: 70 })
  expect(await place(page)).toBeGreaterThan(away)
  await expect(circle(page)).not.toHaveAttribute("data-armed")
  await hand.lift()
  await expect.poll(() => place(page)).toBe(away)
  await expect(says(page)).toBeEmpty()
})

test("a second finger, or a pull back up, calls it off", async ({ page }) => {
  await ready(page, "/leads")
  const away = await place(page)
  const hand = await fingers(page)
  await hand.drag(MIDDLE, { x: 0, y: 220 })
  await hand.send("touchStart", [
    { x: 200, y: 420 },
    { x: 100, y: 300 },
  ])
  await expect.poll(() => place(page)).toBe(away)
  await hand.lift()
  await hand.drag(MIDDLE, { x: 0, y: 220 })
  await hand.send("touchMove", [{ x: 200, y: 180 }])
  await hand.lift()
  await expect.poll(() => place(page)).toBe(away)
  await expect(says(page)).toBeEmpty()
})

test("scrolling stays scrolling: up from the top, down from further on, sideways", async ({
  page,
}) => {
  await ready(page, "/more")
  const away = await place(page)
  const y = () => page.evaluate(() => scrollY)
  const hand = await fingers(page)
  await hand.drag({ x: 200, y: 400 }, { x: 0, y: -160 })
  await hand.lift()
  await expect.poll(y).toBeGreaterThan(100)
  const there = await y()
  // Further on, the same pull only scrolls back.
  await hand.drag(MIDDLE, { x: 0, y: 60 })
  expect(await place(page)).toBe(away)
  await hand.lift()
  await expect.poll(y).toBeLessThan(there)
  await page.evaluate(() => scrollTo(0, 0))
  await hand.drag(MIDDLE, { x: 150, y: 100 })
  expect(await place(page)).toBe(away)
  await hand.lift()
})

test("by keyboard: it shows when focus is on it, and Enter refreshes", async ({
  page,
}) => {
  await ready(page, "/leads")
  await page.keyboard.press("Tab")
  await page.keyboard.press("Tab")
  await expect(circle(page)).toBeFocused()
  await expect(circle(page)).toBeInViewport({ ratio: 1 })
  await page.keyboard.press("Enter")
  await expect(says(page)).toHaveText("Up to date")
  await expect(circle(page)).toBeFocused()
})

// WCAG 2.5.7: the same without dragging, and without a keyboard.
for (const [how, path, width] of [
  ["one tap on More", "/more", 400],
  ["one click in the wide menu", "/leads", 1280],
] as const) {
  test(`${how} refreshes too, and the circle shows it`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await ready(page, path)
    const away = await place(page)
    const button = named(page).and(page.locator(":not([data-slot=refresh])"))
    await expect(button).toBeInViewport({ ratio: 1 })
    if (width < 1024) await button.tap()
    else await button.click()
    await expect(says(page)).toHaveText("Refreshing…")
    await expect(circle(page)).toBeInViewport({ ratio: 1 })
    await expect(says(page)).toHaveText("Up to date")
    await expect.poll(() => place(page)).toBe(away)
    await expect(page).toHaveURL(path)
    await expect(button).toBeFocused()
  })
}

test("the browser's own is off where ours is, and only there", async ({
  page,
}) => {
  // Chromium reads it from the body, the standard from the root.
  const both = () =>
    page.evaluate(() =>
      [document.documentElement, document.body].map(
        (el) => getComputedStyle(el).overscrollBehaviorY
      )
    )
  await open(page, "/more/jobs")
  expect(await both()).toEqual(["contain", "contain"])
  await open(page, "/no-such-page")
  expect(await both()).toEqual(["contain", "contain"])
  await expect(circle(page)).toHaveCount(1)
  await open(page, "/dev/device")
  expect(await both()).toEqual(["auto", "auto"])
})
