import { expect, type Page, test } from "@playwright/test"
import { open, TABS } from "./screens"

// DN-14 T7d: swiping between the tabs, as in Instagram (docs/design/
// screens.md, Everywhere), with real touches on the built Worker.
test.use({ hasTouch: true, viewport: { width: 400, height: 600 } })

type Spot = { x: number; y: number }

/** Fingers on the screen, through Chrome's DevTools protocol. */
async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page)
  /** `timestamp`, in seconds, is when it happened: now, unless it says. */
  const send = (
    type: "touchStart" | "touchMove" | "touchEnd",
    at: Spot[],
    timestamp = Date.now() / 1000
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: at.map((spot, id) => ({ ...spot, id })),
      timestamp,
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
    /** 90 px sideways in 64 ms, and up. Each touch carries its own time, as
     *  a phone's do: a slow machine must not make it a slow finger. */
    async flick(from: Spot, side: 1 | -1) {
      const start = Date.now() / 1000
      await send("touchStart", [from], start)
      for (let step = 1; step <= 4; step++) {
        const x = from.x + side * 22.5 * step
        await send("touchMove", [{ x, y: from.y }], start + step * 0.016)
        await page.waitForTimeout(16)
      }
      await send("touchEnd", [], start + 5 * 0.016)
    },
  }
}

/** A tab's own screen: its address is there before it, and a swipe is dropped
 *  when its screen goes away under the finger. */
const screen = (page: Page, name: string) =>
  page.locator("main").getByRole("heading", { level: 1, name })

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

/** What each frame shows from the first touch on, each once: the pages in the
 *  window, "over" when one covers the other, and how far it is scrolled. */
async function filmed(page: Page) {
  await page.evaluate(() => {
    const film: string[] = []
    Object.assign(window, { film })
    const look = () => {
      const beside = document.querySelector<HTMLElement>("[data-slot=beside]")
      const shown = [
        document.querySelector("#main"),
        beside?.checkVisibility() ? beside : null,
      ].flatMap((el) => {
        const x = el?.getBoundingClientRect().x ?? 999
        const name = el?.querySelector("h1")?.textContent ?? "nothing"
        return Math.abs(x) < 399 ? [{ x, name }] : []
      })
      const [one, two] = shown
      const over = one && two && Math.abs(one.x - two.x) < 399 ? " over" : ""
      const names = shown.map(({ name }) => name).join("+")
      film.push(`${names}${over}, at ${Math.round(scrollY)}`)
      requestAnimationFrame(look)
    }
    addEventListener("touchstart", () => requestAnimationFrame(look), {
      once: true,
    })
  })
  return () =>
    page.evaluate(() => [
      ...new Set((window as unknown as { film: string[] }).film),
    ])
}

/** The browser never has nothing to do: only a finger asks for the code. */
const neverIdle = (page: Page) =>
  page.addInitScript(() => {
    window.requestIdleCallback = () => 0
  })

/** Beside Leads: the code of Approve is here and has started, asked for by a
 *  finger that only came down. What a film misses then is our own doing. */
async function approveIsHere(
  page: Page,
  hand: Awaited<ReturnType<typeof fingers>>
) {
  const code = page.waitForResponse(/\/assets\/approve-/)
  await hand.send("touchStart", [MIDDLE])
  await hand.lift()
  await page.evaluate(
    async (file) => {
      await import(file)
    },
    (await code).url()
  )
}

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
  for (const [path, name] of [
    ["/leads", "Leads"],
    ["/approve", "Approve"],
    ["/inbox", "Inbox"],
    ["/deals", "Deals"],
  ] as const) {
    await hand.flick({ x: 250, y: 300 }, -1)
    await expect(page).toHaveURL(path)
    await expect(screen(page, name)).toBeVisible()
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
  await hand.flick({ x: 150, y: 300 }, 1)
  await expect(page).toHaveURL("/inbox")
})

test("the next tab is never missing and never there twice, in any frame", async ({
  page,
}) => {
  await neverIdle(page)
  await open(page, "/leads")
  await page.evaluate(() => {
    document.body.style.minHeight = "2000px"
    scrollTo(0, 120)
  })
  const hand = await fingers(page)
  await approveIsHere(page, hand)
  const film = await filmed(page)
  // Each tab's first time beside another, as fast as a flick is.
  await hand.drag({ x: 330, y: 300 }, { x: -270, y: 0 }, 5)
  await hand.lift()
  await expect(page).toHaveURL("/approve")
  await expect.poll(() => seen(page)).toMatchObject(AT_REST)
  expect(await film()).toEqual([
    "Leads, at 120",
    "Leads+Approve, at 120",
    "Approve, at 120",
    "Approve, at 0",
  ])
})

test("a swipe that goes back never shows the other tab over this one", async ({
  page,
}) => {
  await neverIdle(page)
  await open(page, "/leads")
  const hand = await fingers(page)
  await approveIsHere(page, hand)
  const film = await filmed(page)
  for (const x of [-120, 120]) {
    await hand.drag(MIDDLE, { x, y: 0 })
    await page.waitForTimeout(150)
    await hand.lift()
    await page.waitForTimeout(400)
    expect(await seen(page)).toMatchObject({ ...AT_REST, at: 1 })
  }
  expect((await film()).sort((a, b) => a.length - b.length)).toEqual([
    "Leads, at 0",
    "Leads+Today, at 0",
    "Leads+Approve, at 0",
  ])
})

for (const [where, path, scrolled, x] of [
  ["at the top", "/leads", 0, -270],
  ["scrolled down", "/leads", 120, -270],
  ["with no tab behind it", "/", 120, 270],
] as const) {
  test(`a tap right after a flick is heard, ${where}`, async ({ page }) => {
    await open(page, path)
    await page.evaluate((y) => {
      document.body.style.minHeight = "2000px"
      scrollTo(0, y)
    }, scrolled)
    const hand = await fingers(page)
    await hand.drag({ x: x < 0 ? 330 : 70, y: 300 }, { x, y: 0 }, 6)
    await hand.lift()
    await page.waitForTimeout(100)
    await page.getByRole("link", { name: "Deals" }).tap()
    await expect(page).toHaveURL("/deals")
    await expect.poll(() => seen(page)).toMatchObject({ ...AT_REST, at: 4 })
  })
}

test("what moves sideways inside a tab keeps the finger to itself", async ({
  page,
}) => {
  await open(page, "/leads")
  await page.evaluate(() => {
    const box = document.createElement("div")
    box.style.cssText = "position:absolute;inset:100px 0 auto;display:grid"
    const row = document.createElement("div")
    row.id = "row"
    row.style.cssText = "overflow-x:auto;height:60px"
    const wide = document.createElement("p")
    wide.textContent = "wide"
    wide.style.cssText = "width:2000px;height:60px"
    const range = document.createElement("input")
    range.type = "range"
    range.style.cssText = "height:60px;width:100%"
    row.appendChild(wide)
    box.appendChild(row)
    box.appendChild(range)
    document.querySelector("#main")?.appendChild(box)
  })
  const hand = await fingers(page)
  for (const y of [130, 190]) {
    await hand.drag({ x: 330, y }, { x: -270, y: 0 })
    expect(await seen(page)).toMatchObject({ main: 0, beside: null })
    await hand.lift()
  }
  const row = page.locator("#row")
  expect(await row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100)
  await expect(page).toHaveURL("/leads")
})

test("going back with a finger on the page lets go of it", async ({ page }) => {
  await open(page, "/leads")
  await page.getByRole("link", { name: "Deals" }).tap()
  await expect(page).toHaveURL("/deals")
  await expect(screen(page, "Deals")).toBeVisible()
  const hand = await fingers(page)
  await hand.drag({ x: 70, y: 300 }, { x: 200, y: 0 })
  await page.evaluate(() => history.back())
  await expect(page).toHaveURL("/leads")
  await expect(
    page.getByRole("heading", { name: "No leads yet" })
  ).toBeVisible()
  await hand.send("touchMove", [{ x: 300, y: 300 }])
  expect(await seen(page)).toMatchObject({ ...AT_REST, at: 1 })
  await hand.lift()
  await page.waitForTimeout(400)
  await expect(page).toHaveURL("/leads")
})

// DN-50: the first swipe could start before the code of the tab beside it.
test.describe("the first swipe after opening the app", () => {
  test.use({ serviceWorkers: "block" })
  for (const slower of [1, 6])
    test(`shows no bare wallpaper, ${slower} times slowed down`, async ({
      page,
    }) => {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: slower })
      const asked: string[] = []
      page.on("request", (request) => asked.push(request.url()))
      const here = (name: string) =>
        asked.filter((url) => url.includes(`/assets/${name}-`)).length
      await open(page, "/leads")
      // Nobody has touched it.
      await expect.poll(() => here("approve")).toBe(1)
      await page.waitForLoadState("networkidle")
      // Only the two beside it (docs/adr/0002, "Updates").
      expect([here("inbox"), here("deals")]).toEqual([0, 0])
      await page.evaluate(() => {
        const bare: number[] = []
        Object.assign(window, { bare })
        const look = () => {
          const x = document.querySelector("#main")?.getBoundingClientRect().x
          const beside = document.querySelector("[data-slot=beside]")
          if (x && !beside?.querySelector("h1")) bare.push(x)
          requestAnimationFrame(look)
        }
        requestAnimationFrame(look)
      })
      const hand = await fingers(page)
      await hand.drag({ x: 330, y: 300 }, { x: -200, y: 0 })
      expect((await seen(page)).beside?.name).toBe("Approve")
      expect(
        await page.evaluate(
          () => (window as unknown as { bare: number[] }).bare
        )
      ).toEqual([])
      await hand.lift()
    })
})

test.describe("a tab whose code has not arrived", () => {
  test.use({ serviceWorkers: "block" })
  test("is asked for as the finger comes down, before it moves", async ({
    page,
    context,
  }) => {
    await neverIdle(page)
    await open(page, "/leads")
    const approve = page.waitForResponse(/\/assets\/approve-/)
    const hand = await fingers(page)
    await hand.send("touchStart", [MIDDLE])
    await (await approve).finished()
    await page.waitForTimeout(100)
    await context.setOffline(true)
    await hand.send("touchMove", [{ x: 180, y: 300 }])
    await hand.send("touchMove", [{ x: 100, y: 300 }])
    await expect
      .poll(async () => (await seen(page)).beside?.name)
      .toBe("Approve")
    await hand.lift()
  })

  test("leaves this one in its place until it has, as after a tap", async ({
    page,
  }) => {
    // Lost at first, then held up.
    let lost = true
    let free = () => {}
    const held = new Promise<void>((done) => (free = done))
    await page.route(/\/assets\/approve-[^/]*\.js$/, async (route) => {
      if (lost) return route.abort()
      await held
      return route.continue()
    })
    await open(page, "/leads")
    await page.evaluate(() => Object.assign(window, { same: true }))
    const hand = await fingers(page)
    await hand.drag({ x: 330, y: 300 }, { x: -120, y: 0 })
    await page.waitForTimeout(150)
    await hand.lift()
    await page.waitForTimeout(400)
    // Only looked at: that is no reason to load the app anew.
    expect(await seen(page)).toMatchObject({ ...AT_REST, at: 1 })
    expect(await page.evaluate(() => "same" in window)).toBe(true)
    lost = false
    await hand.drag({ x: 330, y: 300 }, { x: -270, y: 0 })
    await hand.lift()
    await expect(page).toHaveURL("/approve")
    await page.waitForTimeout(100)
    expect(await seen(page)).toMatchObject(AT_REST)
    await expect(page.getByText("No leads yet")).toBeInViewport()
    free()
    await expect(page.getByText("No leads yet")).toBeHidden()
    await expect.poll(() => seen(page)).toMatchObject({ ...AT_REST, at: 2 })
    expect(await page.evaluate(() => "same" in window)).toBe(true)
  })
})

// DN-57: the swipe asked for its tab once this one was back in its place,
// after the tap, and won.
test.describe("two tabs whose code has not arrived", () => {
  test.use({ serviceWorkers: "block" })
  test("the one tapped after the swipe is the one that opens", async ({
    page,
  }) => {
    let free = () => {}
    const held = new Promise<void>((done) => (free = done))
    await page.route(/\/assets\/(approve|deals)-[^/]*\.js$/, async (route) => {
      await held
      return route.continue()
    })
    await neverIdle(page)
    await open(page, "/leads")
    const hand = await fingers(page)
    await hand.drag({ x: 330, y: 300 }, { x: -270, y: 0 }, 6)
    await hand.lift()
    await page.getByRole("link", { name: "Deals" }).tap()
    // Longer than the way back takes.
    await page.waitForTimeout(500)
    await expect(page).toHaveURL("/deals")
    free()
    await expect.poll(() => seen(page)).toMatchObject({ ...AT_REST, at: 4 })
    await expect(page).toHaveURL("/deals")
  })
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
  await expect(screen(page, "Deals")).toBeVisible()
  expect(await seen(page)).toMatchObject({ ...AT_REST, at: 4 })
  const hand = await fingers(page)
  await hand.drag({ x: 70, y: 300 }, { x: 270, y: 0 })
  await hand.lift()
  await expect(page).toHaveURL("/inbox")
  await expect.poll(() => seen(page)).toMatchObject({ ...AT_REST, at: 3 })
})
