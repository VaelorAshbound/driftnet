import { expect, type Page, test } from "@playwright/test"
import { SCREENS, open, isNoLead } from "./screens"

// DN-14 T3: the Columns layout from 1024px (docs/design/screens.md §1), on
// the built Worker: the menu, the main column and room for a side column,
// centred together as one block.
const FRAMED = Object.entries(SCREENS).flatMap(([path, screen]) =>
  screen.frame ? [{ path, status: screen.status, ...screen.frame }] : []
)
/** The menu's rows, in order: every screen but the More page itself, and the
 *  pages under one of its pages. */
const ROWS = FRAMED.filter(
  ({ path, status }) =>
    status === 200 &&
    path !== "/more" &&
    !/^\/(leads|more\/(jobs|settings))\//.test(path)
)

/** Screens with content. The others hold one card that says what is to come. */
const FILLED = [
  "/more",
  "/more/settings",
  "/more/settings/identity",
  "/more/devices",
  "/more/notifications",
  "/more/costs",
  "/more/jobs/$runId",
]

const nav = (page: Page) => page.getByRole("navigation", { name: "Main" })

for (const { width, x } of [
  { width: 1024, x: 108 },
  { width: 1279, x: 235.5 },
  { width: 1280, x: 304 },
  { width: 1920, x: 624 },
]) {
  test(`${width}px: the main column starts at ${x} on every screen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    for (const { path } of FRAMED) {
      await open(page, path)
      const box = await page.getByRole("main").boundingBox()
      expect([box?.x, box?.width], path).toEqual([x, 600])
      // The card fills it. Content starts under the top bar (16 above it, 48
      // high, 20 below); a lone card sits in the middle of the window.
      const card = await page
        .locator('main [data-slot="card"]')
        .first()
        .boundingBox()
      expect([card?.x, card?.width], path).toEqual([x, 600])
      if (FILLED.includes(path)) expect(card?.y, path).toBe(84)
      else {
        const { y = 0, height = 0 } = card ?? {}
        expect(Math.abs(y + height / 2 - 400), path).toBeLessThanOrEqual(1)
      }
      const wide = await page.evaluate(
        () => document.documentElement.scrollWidth
      )
      expect(wide, path).toBeLessThanOrEqual(width)
    }
  })
}

for (const { path, status, name } of FRAMED) {
  test(`${path}, wide: the menu is the one nav, and marks where you are`, async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    const ownUrl = new URL(path, baseURL).href
    const problems: string[] = []
    page.on("console", (m) => {
      if (m.type() !== "error" && m.type() !== "warning") return
      // The browser logs a 404 page's own status: expected.
      if (status === 404 && m.location().url === ownUrl) return
      if (isNoLead(path, m)) return
      problems.push(m.text())
    })
    page.on("pageerror", (e) => problems.push(e.message))
    await open(page, path)
    await expect(page.getByRole("navigation")).toHaveCount(1)
    await expect(nav(page).getByRole("link")).toHaveText(
      ROWS.map((row) => row.name)
    )
    const here = ROWS.some((row) => row.path === path) ? [name] : []
    await expect(nav(page).locator('[aria-current="page"]')).toHaveText(here)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name)
    expect(problems).toEqual([])
  })
}

test("the keyboard alone: every row of the menu opens its screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 800 })
  await open(page, "/")
  await page.evaluate(() => Object.assign(window, { __samePage: true }))
  for (const { path, name } of ROWS.slice(1)) {
    const row = nav(page).getByRole("link", { name, exact: true })
    await row.focus()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(path)
    await expect(page).toHaveTitle(`${name} · Driftnet`)
    await expect(row).toHaveAttribute("aria-current", "page")
    // Focus is on the new screen, so the next Tab goes into it.
    await expect(
      page.locator("main:focus, main [data-screen-name]:focus")
    ).toHaveCount(1)
  }
  expect(await page.evaluate(() => "__samePage" in window)).toBe(true)
})
