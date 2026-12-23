import { expect, type Page, test } from "@playwright/test"
import { open, TABS } from "./screens"

// DN-14 T7d: swiping between the tabs, as in Instagram (docs/design/
// screens.md, Everywhere), with real touches on the built Worker.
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
    async drag(from: Spot, by: Spot, steps = 10) {
      await send("touchStart", [from])
      for (let step = 1; step <= steps; step++) {
        const part = step / steps
        await send("touchMove", [
          { x: from.x + by.x * part, y: from.y + by.y * part },
        ])
        await page.waitForTimeout(16)
      }
    },
    lift: () => send("touchEnd", []),
  }
}

/** Where both pages and the lens are, in px from the window's left. */
const seen = (page: Page) =>
  page.evaluate(() => {
    const beside = document.querySelector<HTMLElement>("[data-slot=beside]")
    const lens = document.querySelector("[data-slot=tab-lens]")
    const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id)
    return {
      main: document.querySelector("#main")?.getBoundingClientRect().x,
      beside: beside?.checkVisibility()
        ? {
            name: beside.querySelector("h1")?.textContent,
            x: beside.getBoundingClientRect().x,
          }
        : null,
      at: lens && Number(getComputedStyle(lens).getPropertyValue("--at")),
      twice: ids.filter((id, i) => ids.indexOf(id) !== i),
      sideways: document.documentElement.scrollWidth - innerWidth,
    }
  })
const AT_REST = { main: 0, beside: null, twice: [], sideways: 0 }

const MIDDLE = { x: 200, y: 300 }
const focused = (page: Page) =>
  page.evaluate(() => document.activeElement?.localName)

test("the page follows the finger, the next one beside it, and the lens goes along", async ({
  page,
}) => {
  await open(page, "/leads")
  const hand = await fingers(page)
  await hand.drag(MIDDLE, { x: -150, y: 20 })
  await expect.poll(async () => (await seen(page)).beside?.name).toBe("Approve")
  const { main = NaN, beside, at, ...rest } = await seen(page)
  expect(main).toBeLessThan(-100)
  expect(main).toBeGreaterThan(-151)
  // One page ends where the other begins.
  expect(beside?.x).toBeCloseTo(main + 400, 0)
  expect(at).toBeCloseTo(1 - main / 400, 1)
  expect(rest).toEqual({ twice: [], sideways: 0 })
  // Nothing has changed yet: not the address, nor the name of the page.
  await expect(page).toHaveURL("/leads")
  await expect(page).toHaveTitle("Leads · Driftnet")
  // Held still, then let go: too short.
  await page.waitForTimeout(150)
  await hand.lift()
  await expect.poll(() => seen(page)).toMatchObject({ ...AT_REST, at: 1 })
  await expect(page).toHaveURL("/leads")
})

test("past half way it opens the next tab, as a tap on it does", async ({
  page,
}) => {
  await open(page, "/leads")
  const pages = await page.evaluate(() => history.length)
  const hand = await fingers(page)
  await hand.drag({ x: 330, y: 300 }, { x: -270, y: 0 })
  await page.waitForTimeout(150)
  await hand.lift()
  await expect(page).toHaveURL("/approve")
  await expect(page).toHaveTitle("Approve · Driftnet")
  await expect.poll(() => seen(page)).toMatchObject({ ...AT_REST, at: 2 })
  expect(await focused(page)).toBe("main")
  expect(await page.evaluate(() => history.length)).toBe(pages + 1)
  expect(await page.evaluate(() => history.state.tab)).toBe(true)
  await page.goBack()
  await expect(page).toHaveURL("/leads")
  await expect.poll(() => seen(page)).toMatchObject({ ...AT_REST, at: 1 })
})

test("every tab shows its own screen beside the one before it", async ({
  page,
}) => {
  for (const [i, { name }] of TABS.entries()) {
    const before = TABS[i - 1]
    if (!before) continue
    await open(page, before.path)
    const hand = await fingers(page)
    await hand.drag(MIDDLE, { x: -120, y: 0 })
    await expect.poll(async () => (await seen(page)).beside?.name).toBe(name)
    await page.waitForTimeout(150)
    await hand.lift()
    await expect.poll(() => seen(page)).toMatchObject(AT_REST)
  }
})

test("flick after flick, from the first tab to the last and back", async ({
  page,
}) => {
  await open(page, "/")
  const hand = await fingers(page)
  for (const path of ["/leads", "/approve", "/inbox", "/deals"]) {
    await hand.drag({ x: 250, y: 300 }, { x: -90, y: 0 }, 4)
    await hand.lift()
    await expect(page).toHaveURL(path)
  }
  // Behind the last there is nothing: it gives a little, and comes back.
  await hand.drag({ x: 330, y: 300 }, { x: -270, y: 0 })
  const { main = NaN, beside } = await seen(page)
  expect(main).toBeLessThan(-40)
  expect(main).toBeGreaterThan(-120)
  expect(beside).toBeNull()
  await hand.lift()
  await expect.poll(() => seen(page)).toMatchObject({ ...AT_REST, at: 4 })
  await expect(page).toHaveURL("/deals")
  await hand.drag({ x: 150, y: 300 }, { x: 90, y: 0 }, 4)
  await hand.lift()
  await expect(page).toHaveURL("/inbox")
})

test("the next tab is never missing and never there twice, in any frame", async ({
  page,
}) => {
  await open(page, "/leads")
  // What each frame shows, from the moment the finger lifts.
  await page.evaluate(() => {
    const frames: string[] = []
    Object.assign(window, { frames_: frames })
    const look = () => {
      const beside = document.querySelector<HTMLElement>("[data-slot=beside]")
      const shown = [
        document.querySelector("#main"),
        beside?.checkVisibility() ? beside : null,
      ].flatMap((el) => {
        const x = el?.getBoundingClientRect().x ?? 999
        const name = el?.querySelector("h1")?.textContent
        return Math.abs(x) < 399 ? [name] : []
      })
      frames.push(`${shown.join("+")}, at ${Math.round(scrollY)}`)
      requestAnimationFrame(look)
    }
    addEventListener("touchend", () => requestAnimationFrame(look))
    document.body.style.minHeight = "2000px"
    scrollTo(0, 120)
  })
  const hand = await fingers(page)
  await hand.drag({ x: 330, y: 300 }, { x: -270, y: 0 })
  await hand.lift()
  await expect(page).toHaveURL("/approve")
  await expect.poll(() => seen(page)).toMatchObject(AT_REST)
  const frames = await page.evaluate(
    () => (window as unknown as { frames_: string[] }).frames_
  )
  expect([...new Set(frames)]).toEqual([
    "Leads+Approve, at 120",
    "Approve, at 120",
    "Approve, at 0",
  ])
})

test("up and down stays the browser's, however far the finger goes sideways", async ({
  page,
}) => {
  await open(page, "/leads")
  await page.evaluate(() => {
    document.body.style.minHeight = "2000px"
  })
  const hand = await fingers(page)
  // Mostly up, then far to the side: it scrolls, and only that.
  await hand.drag({ x: 300, y: 500 }, { x: -20, y: -200 })
  await hand.send("touchMove", [{ x: 60, y: 290 }])
  expect(await seen(page)).toMatchObject(AT_REST)
  await hand.lift()
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100)
  await expect(page).toHaveURL("/leads")
})

test("pulling down stays the circle's", async ({ page }) => {
  await open(page, "/leads")
  const hand = await fingers(page)
  await hand.drag({ x: 200, y: 200 }, { x: 40, y: 220 })
  const circle = page.getByRole("button", { name: "Refresh", exact: true })
  await expect(circle).toHaveAttribute("data-armed", "")
  await hand.send("touchMove", [{ x: 40, y: 420 }])
  expect(await seen(page)).toMatchObject(AT_REST)
  await hand.lift()
  await expect(page).toHaveURL("/leads")
})

for (const [where, path, width] of [
  ["on a page under More", "/more/jobs", 400],
  ["beside the wide menu", "/leads", 1024],
] as const) {
  test(`${where} a finger sideways does nothing`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 })
    await open(page, path)
    const { main } = await seen(page)
    const hand = await fingers(page)
    await hand.drag({ x: 350, y: 300 }, { x: -300, y: 0 })
    expect(await seen(page)).toMatchObject({ main, beside: null })
    await hand.lift()
    await page.waitForTimeout(400)
    await expect(page).toHaveURL(path)
  })
}

test("a tap still opens at once; so does a swipe with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await open(page, "/")
  await page.getByRole("link", { name: "Deals" }).tap()
  await expect(page).toHaveURL("/deals")
  expect(await seen(page)).toMatchObject({ ...AT_REST, at: 4 })
  const hand = await fingers(page)
  await hand.drag({ x: 70, y: 300 }, { x: 270, y: 0 })
  await hand.lift()
  await expect(page).toHaveURL("/inbox")
  await expect.poll(() => seen(page)).toMatchObject({ ...AT_REST, at: 3 })
})
