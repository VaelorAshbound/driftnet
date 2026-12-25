import { expect, type Page, test } from "@playwright/test"
import { open } from "./screens"

// DN-14 T7b: going deeper slides, as in Instagram (docs/design/screens.md,
// Everywhere; the numbers are measured on the owner's screenshots of it),
// on the built Worker, as on a phone.
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 600 })
})

type Move = { press: string } | { history: "back" | "forward" }

/** Starts a move, stops the slide `at` ms in, and says where everything is:
 *  x in px from the window's left. null when nothing slides. */
const frozen = (page: Page, move: Move, at = 60) =>
  page.evaluate(
    async ([what, ms]) => {
      const bar = () =>
        document.querySelector("[data-slot=tab-bar]")?.getBoundingClientRect()
      const still = bar()
      const before = location.pathname
      if ("history" in what) history[what.history]()
      else
        [...document.querySelectorAll<HTMLElement>("a")]
          .find((a) => a.checkVisibility() && a.matches(what.press))
          ?.click()
      const frame = () => new Promise((done) => requestAnimationFrame(done))
      const wait = async (until: () => unknown) => {
        for (let i = 0; i < 40 && !until(); i++) await frame()
      }
      await wait(() => location.pathname !== before)
      if (location.pathname === before) throw new Error("nothing opened")
      const old = () => document.querySelector("[data-slot=leaving]")
      await wait(old)
      const layer = old()
      const main = document.querySelector("main")
      const gone = layer?.querySelector("main")
      if (!layer || !gone || !main?.parentElement) return null
      const slides = document
        .getAnimations()
        .filter((a) => !(a instanceof CSSTransition))
      for (const slide of slides) {
        slide.pause()
        slide.currentTime = ms
      }
      const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id)
      const { left, right } = layer.getBoundingClientRect()
      const seen = {
        old: { x: gone.getBoundingClientRect().left, from: left, to: right },
        fresh: {
          x: main.getBoundingClientRect().left,
          to: main.parentElement.getBoundingClientRect().right,
        },
        name: main.querySelector("h1")?.textContent,
        barMoved: JSON.stringify(bar()) !== JSON.stringify(still),
        sideways: document.documentElement.scrollWidth - innerWidth,
        twice: ids.filter((id, i) => ids.indexOf(id) !== i),
        inert: layer.matches("[inert]"),
        top: gone.querySelector("header")?.getBoundingClientRect().top,
      }
      for (const slide of slides) slide.play()
      return seen
    },
    [move, at] as const
  )

const settled = (page: Page) =>
  expect(page.locator("[data-slot=leaving]")).toHaveCount(0)

const focusedText = (page: Page) =>
  page.evaluate(() => document.activeElement?.textContent)

const IN = [
  { from: "/", press: "[aria-label=More]", name: "More" },
  { from: "/more", press: "main [href='/more/jobs']", name: "Jobs" },
]

for (const { from, press, name } of IN) {
  test(`${from} to ${name}: in from the right, over a page that gives way by a tenth`, async ({
    page,
  }) => {
    await open(page, from)
    const seen = await frozen(page, { press })
    if (!seen) throw new Error("nothing slid")
    const { old, fresh } = seen
    expect(seen.name).toBe(name)
    // Part of the way, and the old page ends where the new one begins.
    expect(fresh.x).toBeGreaterThan(20)
    expect(fresh.x).toBeLessThan(380)
    expect(old.to).toBeCloseTo(fresh.x, 0)
    expect(old.x).toBeCloseTo((fresh.x - 400) / 10, 0)
    // The rest stands still, and nothing is there twice for a screen reader.
    expect(seen).toMatchObject({
      barMoved: false,
      sideways: 0,
      twice: [],
      inert: true,
    })
    await settled(page)
    expect(await page.locator("main").boundingBox()).toMatchObject({ x: 0 })
    await expect.poll(() => focusedText(page)).toBe(name)
  })
}

for (const [how, move] of [
  ["the arrow", { press: "[aria-label='Back to More']" }],
  ["the phone's back", { history: "back" }],
] as const) {
  test(`back by ${how}: out to the right, and the page under it comes along`, async ({
    page,
  }) => {
    await open(page, "/more")
    await frozen(page, { press: "main [href='/more/jobs']" })
    await settled(page)
    const seen = await frozen(page, move)
    if (!seen) throw new Error("nothing slid")
    const { old, fresh } = seen
    expect(seen.name).toBe("More")
    expect(old.x).toBeGreaterThan(20)
    expect(old.x).toBeLessThan(380)
    expect(fresh.to).toBeCloseTo(old.from, 0)
    expect(fresh.x).toBeCloseTo((old.x - 400) / 10, 0)
    expect(seen).toMatchObject({ barMoved: false, sideways: 0, twice: [] })
    await settled(page)
    // The row you came from (DN-40).
    await expect.poll(() => focusedText(page)).toBe("Jobs")
  })
}

test("a scrolled page leaves from where it was, and comes back there", async ({
  page,
}) => {
  await open(page, "/more")
  await page.evaluate(() => scrollTo(0, 150))
  const top = () =>
    page
      .locator("main header")
      .first()
      .evaluate((bar) => bar.getBoundingClientRect().top)
  await expect.poll(top).toBeLessThan(0)
  await page.waitForTimeout(300)
  const was = await top()
  const seen = await frozen(page, { press: "main [href='/more/costs']" }, 0)
  expect(seen?.top).toBeCloseTo(was, 0)
  await settled(page)
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await frozen(page, { history: "back" })
  await settled(page)
  expect(await page.evaluate(() => scrollY)).toBe(150)
})

test("nothing waits for it: a tap half way goes on at once", async ({
  page,
}) => {
  await open(page, "/")
  await frozen(page, { press: "[aria-label=More]" }, 0)
  await page.locator("main [href='/more/jobs']").click()
  await expect(page).toHaveURL("/more/jobs")
  await settled(page)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jobs")
})

test("tabs are instant, there and back", async ({ page }) => {
  await open(page, "/more/jobs")
  expect(await frozen(page, { press: "nav [href='/leads']" })).toBeNull()
  expect(await frozen(page, { press: "nav [href='/inbox']" })).toBeNull()
  expect(await frozen(page, { history: "back" })).toBeNull()
  // From a tab back to a page that isn't under it.
  expect(await frozen(page, { history: "back" })).toBeNull()
  await expect(page).toHaveURL("/more/jobs")
})

test("the tab of a page above is instant too; More from there slides", async ({
  page,
}) => {
  await open(page, "/more/jobs")
  expect(await frozen(page, { press: "nav [href='/']" })).toBeNull()
  expect(await frozen(page, { history: "back" })).toBeNull()
  await expect(page).toHaveURL("/more/jobs")
  expect(await frozen(page, { history: "forward" })).toBeNull()
  expect(await frozen(page, { press: "[aria-label=More]" })).not.toBeNull()
  await settled(page)
  expect(await frozen(page, { history: "back" })).not.toBeNull()
  await settled(page)
  await expect(page).toHaveURL("/")
})

test("none with reduced motion, beside the wide menu, or after the browser's own", async ({
  page,
}) => {
  const press = "main [href='/more/jobs']"
  await open(page, "/more")
  await page.emulateMedia({ reducedMotion: "reduce" })
  expect(await frozen(page, { press })).toBeNull()
  expect(await frozen(page, { history: "back" })).toBeNull()
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.setViewportSize({ width: 1024, height: 768 })
  expect(await frozen(page, { press: "[href='/more/jobs']" })).toBeNull()
  expect(await frozen(page, { history: "back" })).toBeNull()
  await page.setViewportSize({ width: 400, height: 600 })
  await frozen(page, { press })
  await settled(page)
  // Safari shows its own slide under a finger, then says so.
  await page.evaluate(() =>
    Object.defineProperty(NavigateEvent.prototype, "hasUAVisualTransition", {
      get: () => true,
    })
  )
  expect(await frozen(page, { history: "back" })).toBeNull()
  await expect(page).toHaveURL("/more")
})
