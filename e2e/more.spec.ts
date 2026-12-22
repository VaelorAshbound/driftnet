import { expect, type Page, test } from "@playwright/test"

// DN-14 T4: More, the pages under it, and the bar that leads back
// (docs/design/screens.md §1), on the built Worker, as on a phone.
test.beforeEach(({ page }) => page.setViewportSize({ width: 400, height: 869 }))

async function open(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState("networkidle")
}

const link = (page: Page, name: string) =>
  page.getByRole("link", { name, exact: true })
/** Where you are in the history, and how long it is. */
const place = (page: Page) =>
  page.evaluate(() => [window.navigation.currentEntry?.index, history.length])
const barTop = (page: Page) =>
  page
    .locator('[data-slot="top-row"]')
    .evaluate((bar) => Math.round(bar.getBoundingClientRect().top))

test("in and out again by the arrow leaves no doubled history entry", async ({
  page,
}) => {
  await open(page, "/")
  const [start = 0] = await place(page)
  await link(page, "More").click()
  await expect(page).toHaveURL("/more")
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
  await link(page, "Jobs").click()
  await expect(page).toHaveURL("/more/jobs")
  await link(page, "Back to More").click()
  await expect(page).toHaveURL("/more")
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
  await link(page, "Back to Today").click()
  await expect(page).toHaveURL("/")
  expect((await place(page))[0]).toBe(start)
})

test("opened directly, the arrow is a link to the page above", async ({
  page,
}) => {
  await open(page, "/more/costs")
  await expect(link(page, "Back to More")).toHaveAttribute("href", "/more")
  await link(page, "Back to More").click()
  await expect(page).toHaveURL("/more")
  // The phone's own back button returns to where you came from.
  await page.goBack()
  await expect(page).toHaveURL("/more/costs")
})

test("the hub: every page in its group, and what is still coming", async ({
  page,
}) => {
  await open(page, "/more")
  for (const [group, rows] of [
    ["Account", ["Settings", "Sign-in and devices", "Notifications"]],
    ["Engine", ["Jobs", "Costs"]],
  ] as const)
    await expect(
      page.getByRole("region", { name: group }).getByRole("link")
    ).toHaveText([...rows])
  const coming = page.getByRole("region", { name: "Coming later" })
  await expect(coming.getByRole("link")).toHaveCount(0)
  await expect(coming).toContainText(/Proof pages\s*Coming/)
  await expect(coming).toContainText(/Public audit\s*Coming/)
})

test("from 1024px the menu lists them, so Today has no More button", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page, "/")
  await expect(link(page, "More")).toHaveCount(0)
  await open(page, "/more/jobs")
  // The bar stands over the main column.
  const bar = page.getByRole("heading", { level: 1 }).locator("..")
  expect((await bar.boundingBox())?.x).toBe(304)
})

test("the bar leaves with the scroll, and comes back with it or with focus", async ({
  page,
}) => {
  await open(page, "/more")
  await page.getByRole("main").evaluate((main) => {
    main.style.minHeight = "4000px"
  })
  await expect.poll(() => barTop(page)).toBe(0)
  await page.mouse.move(200, 400)
  await page.mouse.wheel(0, 1500)
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(1500)
  await expect.poll(() => barTop(page)).toBeLessThan(-60)
  await page.mouse.wheel(0, -200)
  await expect.poll(() => barTop(page)).toBe(0)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => barTop(page)).toBeLessThan(-60)
  // The keyboard reaches the arrow: the bar comes to it, the page stays.
  const before = await page.evaluate(() => scrollY)
  await link(page, "Settings").evaluate((row) =>
    (row as HTMLElement).focus({ preventScroll: true })
  )
  await page.keyboard.press("Shift+Tab")
  await expect(link(page, "Back to Today")).toBeFocused()
  await expect.poll(() => barTop(page)).toBe(0)
  expect(await page.evaluate(() => scrollY)).toBe(before)
})
