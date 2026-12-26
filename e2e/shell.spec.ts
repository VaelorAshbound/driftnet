import { expect, type Page, test } from "@playwright/test"
import { SCREENS, TABS, open, isNoLead } from "./screens"

// DN-14: the app's frame (docs/design/screens.md §1), on the built Worker.
const FRAMED = Object.entries(SCREENS).flatMap(([path, screen]) =>
  screen.frame ? [{ path, status: screen.status, ...screen.frame }] : []
)

const nav = (page: Page) => page.getByRole("navigation", { name: "Main" })

/** What has focus: its tag, and the name a screen reader says. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement
    const by = el?.getAttribute("aria-labelledby")
    const label = by ? document.getElementById(by) : el
    return `${el?.localName}: ${label?.textContent}`
  })

for (const { path, status, name, tab } of FRAMED) {
  test(`${path}: one nav, one main, one h1, and nothing breaks`, async ({
    page,
    baseURL,
  }) => {
    // A phone; the menu that replaces the tabs when wide: columns.spec.ts.
    await page.setViewportSize({ width: 400, height: 869 })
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
    await expect(page.getByRole("main")).toHaveCount(1)
    await expect(page.getByRole("navigation")).toHaveCount(1)
    await expect(nav(page).getByRole("link")).toHaveText(
      TABS.map((t) => new RegExp(t.name))
    )
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(name)
    // The place you're at, and no other: a page that is no tab has none.
    const current = nav(page).locator('[aria-current="page"]')
    if (tab) await expect(current).toHaveAccessibleName(name)
    else await expect(current).toHaveCount(0)
    // A page never opens with focus already moved.
    expect(await focused(page)).toMatch(/^body:/)
    expect(problems).toEqual([])
  })
}

test("the page comes before the toasts, whichever page came first", async ({
  page,
}) => {
  const order = () =>
    page.evaluate(() => {
      const [main, toasts] = ["main", "[data-slot=toast-viewport]"].map(
        (part) => document.querySelector(part)
      )
      if (!main || !toasts) return "not there yet"
      const after = main.compareDocumentPosition(toasts)
      return after & Node.DOCUMENT_POSITION_FOLLOWING
        ? "page, toasts"
        : "toasts, page"
    })
  for (const path of ["/", "/no-such-page", "/spike/push", "/dev/device"]) {
    await open(page, path)
    await expect.poll(order, path).toBe("page, toasts")
  }
  await open(page, "/no-such-page")
  await page.getByRole("link", { name: "Go to Today" }).click()
  await expect(page).toHaveURL("/")
  await expect.poll(order).toBe("page, toasts")
})

test("a tab opens in place, with its title, and focus on the screen", async ({
  page,
}) => {
  await open(page, "/")
  await page.evaluate(() => Object.assign(window, { __samePage: true }))
  for (const { path, name } of [...TABS.slice(1), ...TABS.slice(0, 1)]) {
    await nav(page).getByRole("link", { name }).click()
    await expect(page).toHaveURL(path)
    await expect(page).toHaveTitle(`${name} · Driftnet`)
    await expect.poll(() => focused(page)).toBe(`main: ${name}`)
  }
  await page.goBack()
  await expect(page).toHaveURL("/deals")
  await expect.poll(() => focused(page)).toBe("main: Deals")
  expect(await page.evaluate(() => "__samePage" in window)).toBe(true)
})

test("tapping the tab you're on goes back to its top, in place", async ({
  page,
}) => {
  await open(page, "/leads")
  await page.getByRole("main").evaluate((main) => {
    main.style.minHeight = "3000px"
  })
  await page.evaluate(() => scrollTo(0, 1500))
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(1500)
  const pages = await page.evaluate(() => history.length)
  await nav(page).getByRole("link", { name: "Leads" }).click()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  expect(await page.evaluate(() => history.length)).toBe(pages)
})

test("back to a page under More: focus on its name", async ({ page }) => {
  await open(page, "/more/jobs")
  await nav(page).getByRole("link", { name: "Leads" }).click()
  await expect.poll(() => focused(page)).toBe("main: Leads")
  await page.goBack()
  await expect(page).toHaveURL("/more/jobs")
  await expect.poll(() => focused(page)).toBe("h1: Jobs")
})

test("the keyboard alone: skip to the content, then change tab", async ({
  page,
}) => {
  await open(page, "/leads")
  await page.keyboard.press("Tab")
  const skip = page.getByRole("link", { name: "Skip to content" })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport({ ratio: 1 })
  await page.keyboard.press("Enter")
  await expect(page.getByRole("main")).toBeFocused()
  await nav(page).getByRole("link", { name: "Inbox" }).focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL("/inbox")
  await expect.poll(() => focused(page)).toBe("main: Inbox")
})

test("nothing scrolls sideways at 360px, not even an unbroken name", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 })
  for (const { path } of FRAMED) {
    await open(page, path)
    const width = await page.evaluate(() => {
      for (const el of document.querySelectorAll("main h1, main h2, main p"))
        el.textContent = "Larkhaven".repeat(7)
      return document.documentElement.scrollWidth
    })
    // Not innerWidth: a phone zooms out to fit what sticks out.
    expect(width, path).toBeLessThanOrEqual(360)
    // And no card cuts it off: every line ends 16px or more from the edge.
    const end = await page.evaluate(() =>
      Math.max(
        ...[...document.querySelectorAll("main :is(h2, p)")].map((el) => {
          const text = document.createRange()
          text.selectNodeContents(el)
          return text.getBoundingClientRect().right
        })
      )
    )
    expect(end, path).toBeLessThanOrEqual(360 - 16)
  }
})

test("on a wider screen the column stays 560px, in the middle", async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 740 })
  await open(page, "/leads")
  const { x, width } = (await page.getByRole("main").boundingBox()) ?? {}
  expect([x, width]).toEqual([170, 560])
})

test("the skip link leaves the history and the scroll alone", async ({
  page,
}) => {
  await open(page, "/leads")
  // On the body: it stays when the screen inside it changes.
  await page.evaluate(() => {
    document.body.style.minHeight = "3000px"
  })
  const pages = await page.evaluate(() => history.length)
  await page.keyboard.press("Tab")
  await page.keyboard.press("Enter")
  await expect(page.getByRole("main")).toBeFocused()
  await expect(page).toHaveURL("/leads")
  expect(await page.evaluate(() => history.length)).toBe(pages)
  await page.evaluate(() => scrollTo(0, 900))
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(900)
  await nav(page).getByRole("link", { name: "Inbox" }).click()
  await expect(page).toHaveURL("/inbox")
  await page.goBack()
  await expect(page).toHaveURL("/leads")
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(900)
})

test("a page's name gets focus with no box around it, like main", async ({
  page,
}) => {
  await open(page, "/more/jobs")
  // From the keyboard, or the browser draws no box anyway.
  await nav(page).getByRole("link", { name: "Leads" }).focus()
  await page.keyboard.press("Enter")
  await expect.poll(() => focused(page)).toBe("main: Leads")
  await page.goBack()
  await expect.poll(() => focused(page)).toBe("h1: Jobs")
  const outline = await page.evaluate(
    () => getComputedStyle(document.activeElement ?? document.body).outlineStyle
  )
  expect(outline).toBe("none")
})

// The phone's insets, on every side (docs/device-xiaomi-17-ultra.md); the
// pages outside the frame are checked in safe-area.spec.ts.
const INSETS = {
  "camera left": { top: 48, right: 0, bottom: 20, left: 48 },
  "camera right": { top: 48, right: 48, bottom: 20, left: 0 },
  "no insets": { top: 0, right: 0, bottom: 0, left: 0 },
}
for (const [phone, insets] of Object.entries(INSETS)) {
  test(`the screen's card keeps clear of the edges (${phone})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 400, height: 869 })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets })
    await open(page, "/leads")
    const main = await page.getByRole("main").boundingBox()
    const card = await page.locator("main [data-slot=card]").boundingBox()
    // The wallpaper runs edge to edge; the content sits 16px in.
    expect(main).toEqual({ x: 0, y: 0, width: 400, height: 869 })
    expect(card?.x).toBeCloseTo(16 + insets.left, 0)
    expect(400 - (card?.x ?? 0) - (card?.width ?? 0)).toBeCloseTo(
      16 + insets.right,
      0
    )
    // In the middle of the space between the top row and the tab bar.
    const top = Math.max(12, insets.top + 8) + 48 + 20
    const bottom = 869 - (Math.max(16, insets.bottom + 4) + 60 + 24)
    expect((card?.y ?? 0) + (card?.height ?? 0) / 2).toBeCloseTo(
      (top + bottom) / 2,
      0
    )
  })
}

test("on a touch screen the app doesn't zoom, and still scrolls", async ({
  browser,
  baseURL,
}) => {
  const phone = await browser.newContext({
    baseURL: baseURL ?? "",
    viewport: { width: 400, height: 869 },
    hasTouch: true,
    isMobile: true,
  })
  const page = await phone.newPage()
  const cdp = await phone.newCDPSession(page)
  /** Fingers at these heights, moved in ten steps to the second ones. */
  const drag = async (from: number[], to: number[]) => {
    const at = (part: number) =>
      from.map((y, id) => ({
        x: 200,
        y: y + ((to[id] ?? y) - y) * part,
        id,
      }))
    const send = (type: "touchStart" | "touchMove", part: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: at(part) })
    await send("touchStart", 0)
    for (let step = 1; step <= 10; step++) await send("touchMove", step / 10)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    })
  }
  const spread = () => drag([380, 480], [230, 630])
  const scale = () => page.evaluate(() => visualViewport?.scale ?? 0)

  // Pages outside the frame are for anyone: they keep the browser's zoom.
  await open(page, "/dev/device")
  await spread()
  await expect.poll(scale).toBeGreaterThan(1.2)

  await open(page, "/leads")
  await page.evaluate(() => {
    document.body.style.minHeight = "3000px"
  })
  await spread()
  await drag([600], [200])
  await expect
    .poll(() => page.evaluate(() => scrollY))
    .toBeGreaterThanOrEqual(200)
  expect(await scale()).toBe(1)
  await phone.close()
})
