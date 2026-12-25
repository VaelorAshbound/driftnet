import type { ReactNode } from "react"
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import { Card } from "#/components/ui/card"
import {
  axeBoth,
  coloursIn,
  finished,
  frames,
  inTheme,
  render,
  slot,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { focusOnNavigation } from "./focus.ts"
import { Frame } from "./frame.tsx"
import { MoreHub } from "./more-hub.tsx"
import { TABS } from "./places.ts"
import { PageScreen, TabScreen } from "./screen.tsx"
import { RefreshHere } from "./refresh-button.tsx"
import { MoreButton } from "./top-bar.tsx"

// DN-14 T4: the top bar and the More page (docs/design/screens.md §1).

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 }

/** A screen in the frame, on the page it belongs to. */
async function show(screen: ReactNode, path = "/more") {
  const component = () => <Frame>{screen}</Frame>
  const router = createRouter({
    routeTree: createRootRoute({ component, notFoundComponent: component }),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  await expect.poll(() => document.querySelector("#main")).toBeTruthy()
  await frames()
  const main = document.querySelector<HTMLElement>("#main")
  const row = document.querySelector<HTMLElement>('[data-slot="top-row"]')
  const control = row?.querySelector("a")
  if (!main || !row || !control) throw new Error("no top row")
  return { main, row, control }
}

const long = <div className="h-[3000px] shrink-0" />
const jobs = <PageScreen name="Jobs">{long}</PageScreen>
const devices = <PageScreen name="Sign-in and devices">{long}</PageScreen>
const today = (
  <TabScreen name="Today" top={<MoreButton />}>
    {long}
  </TabScreen>
)
const hub = (
  <PageScreen name="More" up={TABS[0]} action={<RefreshHere />}>
    <MoreHub />
  </PageScreen>
)

/** The capsule and the name in it. */
function capsule(row: HTMLElement) {
  const name = row.querySelector("h1")
  const bar = name?.parentElement
  if (!name || !bar) throw new Error("no bar")
  return { name, bar }
}

const scrollBy = async (y: number) => {
  window.scrollBy(0, y)
  await frames(4)
}
const top = (el: Element) => Math.round(el.getBoundingClientRect().top)

afterEach(async () => {
  await commands.safeAreaInsets(NO_INSETS)
  await commands.emulateMedia({
    reducedMotion: "no-preference",
    forcedColors: "none",
    contrast: "no-preference",
  })
  await page.viewport(400, 869)
  delete document.documentElement.dataset.surfaces
  document.documentElement.style.fontSize = ""
  scrollTo(0, 0)
  await inTheme("light")
})

describe("the bar", () => {
  test.each([
    { width: 400, insets: NO_INSETS, x: 16, y: 12 },
    { width: 400, insets: { ...NO_INSETS, top: 48 }, x: 16, y: 56 },
    { width: 740, insets: { ...NO_INSETS, left: 48 }, x: 154, y: 12 },
    // Level with the menu beside it.
    { width: 1280, insets: NO_INSETS, x: 304, y: 16 },
    { width: 1280, insets: { ...NO_INSETS, top: 24 }, x: 304, y: 40 },
  ])(
    "$width px, safe area $insets: 48 high, at $x, $y",
    async ({ width, insets, x, y }) => {
      await page.viewport(width, 800)
      await commands.safeAreaInsets(insets)
      const { row, control } = await show(jobs)
      const { bar, name } = capsule(row)
      const box = bar.getBoundingClientRect()
      expect([box.x, box.y, box.height]).toEqual([x, y, 48])
      // It hugs the name: 48 of arrow, the name, 20 of air.
      expect(box.width).toBeCloseTo(
        48 + name.getBoundingClientRect().width + 20,
        0
      )
      expect(box.width).toBeLessThan(130)
      const arrow = control.getBoundingClientRect()
      expect([arrow.width, arrow.height]).toEqual([48, 48])
    }
  )

  // WCAG 2.5.7: pulling down needs a finger that can drag.
  test("Refresh sits at the right end on a phone; from 1024px the menu has it", async () => {
    const { row } = await show(hub)
    const refresh = slot(row, "refresh-here")
    await expect
      .element(page.elementLocator(refresh))
      .toHaveAccessibleName("Refresh")
    const box = refresh.getBoundingClientRect()
    expect([box.right, box.top, box.width, box.height]).toEqual([
      384, 12, 48, 48,
    ])
    await page.viewport(1024, 800)
    expect(refresh.checkVisibility()).toBe(false)
  })

  test.each([
    { how: "360px, text at 200%", width: 360, font: "32px", lines: 1 },
    { how: "320px, text at 200%", width: 320, font: "32px", lines: 2 },
    { how: "a 400px phone at 200%", width: 200, font: "16px", lines: 1 },
  ])("$how: Refresh stays beside the name", async ({ width, font, lines }) => {
    await page.viewport(width, 740)
    document.documentElement.style.fontSize = font
    const { row } = await show(hub)
    const { bar, name } = capsule(row)
    const refresh = slot(row, "refresh-here").getBoundingClientRect()
    expect(refresh.left).toBeGreaterThan(bar.getBoundingClientRect().right)
    expect(refresh.right).toBeLessThanOrEqual(width)
    expect(refresh.width).toBeGreaterThanOrEqual(24)
    expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth)
    // It leaves the name room: not "Mo" and "re" where one line can do.
    const line = parseFloat(getComputedStyle(name).lineHeight)
    expect(Math.round(name.clientHeight / line)).toBe(lines)
  })

  // WCAG 1.4.4: larger text loses nothing.
  test.each([
    { how: "a 400px phone", width: 400, font: "16px" },
    { how: "a 400px phone, text at 200%", width: 400, font: "32px" },
    { how: "a 400px phone zoomed to 200%", width: 200, font: "16px" },
    { how: "a 320px phone, text at 200%", width: 320, font: "32px" },
  ])("$how: the longest name shows whole", async ({ width, font }) => {
    await page.viewport(width, 740)
    document.documentElement.style.fontSize = font
    const { row } = await show(devices)
    const { bar, name } = capsule(row)
    expect(name.scrollHeight).toBeLessThanOrEqual(name.clientHeight)
    expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth)
    expect(name.clientHeight).toBeLessThanOrEqual(bar.clientHeight)
    expect(bar.getBoundingClientRect().right).toBeLessThanOrEqual(width)
  })

  test("content scrolls under it, a glass card too", async () => {
    const { control } = await show(
      <PageScreen name="Jobs">
        <Card className="h-[3000px] shrink-0" />
      </PageScreen>
    )
    scrollTo(0, 600)
    await frames(4)
    scrollTo(0, 500)
    await expect.poll(() => top(control)).toBe(12)
    expect(control.contains(document.elementFromPoint(40, 36))).toBe(true)
  })

  test("the row lets taps through beside its controls", async () => {
    const { row, control } = await show(jobs)
    const under = (x: number) =>
      document.elementFromPoint(x, 36)?.closest("header, main")
    expect(under(380)?.localName).toBe("main")
    expect(under(40)).toBe(row)
    expect(control.contains(document.elementFromPoint(40, 36))).toBe(true)
  })

  test("the arrow's focus outline is drawn inside the capsule", async () => {
    const { row, control } = await show(jobs)
    // Past the skip link and Refresh.
    await userEvent.tab()
    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement).toBe(control)
    const style = getComputedStyle(control)
    expect([
      style.outlineStyle,
      style.outlineWidth,
      style.outlineOffset,
    ]).toEqual(["solid", "2px", "-2px"])
    expect(await worstContrast(capsule(row).bar)).toBeGreaterThanOrEqual(4.5)
  })
})

describe("Today's way to More", () => {
  test("48px, 16px from the right, with our outline", async () => {
    const { control } = await show(today, "/")
    const box = control.getBoundingClientRect()
    expect([box.width, box.height, box.top]).toEqual([48, 48, 12])
    expect(innerWidth - box.right).toBe(16)
    // Past the skip link and Refresh.
    await userEvent.tab()
    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement).toBe(control)
    const { outlineStyle, outlineWidth } = getComputedStyle(control)
    expect([outlineStyle, outlineWidth]).toEqual(["solid", "2px"])
  })

  test("from 1024px it's gone: the menu lists the pages", async () => {
    await page.viewport(1024, 800)
    const { control } = await show(today, "/")
    expect(control.checkVisibility()).toBe(false)
  })
})

describe("with the scroll", () => {
  test("it leaves with the page and comes back with it, pixel for pixel", async () => {
    const { row } = await show(jobs)
    // One long drag: a finger still down is no end of the scroll.
    const drag = new AbortController()
    addEventListener("scrollend", (end) => end.stopImmediatePropagation(), {
      capture: true,
      signal: drag.signal,
    })
    await scrollBy(1000)
    expect(top(row)).toBeLessThanOrEqual(-68)
    await scrollBy(-10)
    await scrollBy(-20)
    expect(top(row)).toBe(-38)
    await scrollBy(-300)
    expect(top(row)).toBe(0)
    await scrollBy(25)
    expect(top(row)).toBe(-25)
    drag.abort()
  })

  test("a page just too short for it to leave: it stays off the content", async () => {
    await page.viewport(400, 800)
    const { row } = await show(
      <PageScreen name="Identity">
        <div className="h-[860px] shrink-0" />
      </PageScreen>
    )
    // Its height, to a page that scrolls 60px: most of the bar, not all.
    const { scrollHeight } = document.documentElement
    await page.viewport(400, scrollHeight - 60)
    await scrollBy(500)
    expect(scrollY).toBe(60)
    // Longer than the bar takes to settle.
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(top(row)).toBe(-60)
  })

  test("near the top of a long page it stays off the content too", async () => {
    const { row } = await show(jobs)
    await scrollBy(60)
    // Longer than the bar takes to settle.
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(top(row)).toBe(-60)
  })

  test("it settles in 200ms on --ease-out", async () => {
    const { row } = await show(jobs)
    await scrollBy(1000)
    window.scrollBy(0, -20)
    await expect.poll(() => row.getAnimations().length).toBe(1)
    const root = getComputedStyle(document.documentElement)
    const timing = row.getAnimations()[0]?.effect?.getTiming()
    expect(`${Number(timing?.duration)}ms`).toBe(
      root.getPropertyValue("--duration-base").replace(/^\.2s$/, "200ms")
    )
    expect(timing?.easing).toBe("cubic-bezier(0.23, 1, 0.32, 1)")
    await finished(row)
    expect(top(row)).toBe(-68)
  })

  test("it never makes the page longer, even when the page gets shorter", async () => {
    const { main, row } = await show(jobs)
    await scrollBy(2500)
    await scrollBy(-200)
    main.querySelector("div.h-\\[3000px\\]")?.remove()
    await frames(4)
    expect(document.documentElement.scrollHeight).toBe(main.offsetHeight)
    await expect.poll(() => top(row)).toBe(0)
  })

  test("from one page to the next of its kind: the top, with its name", async () => {
    const component = () => <Frame>{jobs}</Frame>
    const router = createRouter({
      routeTree: createRootRoute({ component, notFoundComponent: component }),
      history: createMemoryHistory({ initialEntries: ["/more/jobs/1"] }),
      scrollRestoration: true,
    })
    const stop = focusOnNavigation(router, document)
    await router.load()
    render(<RouterProvider router={router} />)
    await expect.poll(() => document.querySelector("#main")).toBeTruthy()
    await scrollBy(1000)
    router.history.push("/more/jobs/2")
    await expect
      .poll(() => document.activeElement?.hasAttribute("data-screen-name"))
      .toBe(true)
    await frames(4)
    expect(scrollY).toBe(0)
    expect(top(slot(document.body, "top-row"))).toBe(0)
    stop()
  })

  test("hidden by the wide layout, it is whole when it comes back", async () => {
    await page.viewport(1280, 800)
    const { row } = await show(today, "/")
    await scrollBy(1000)
    await scrollBy(-30)
    await page.viewport(700, 800)
    await expect.poll(() => row.offsetHeight).toBe(68)
    await frames(4)
    expect(top(row)).toBe(0)
  })

  test("in view, reaching its arrow doesn't move the page", async () => {
    const { row, control } = await show(jobs)
    await scrollBy(1000)
    await scrollBy(-200)
    await expect.poll(() => top(row)).toBe(0)
    const before = scrollY
    control.focus()
    await frames(4)
    expect([scrollY, top(row)]).toEqual([before, 0])
  })

  test("what the keyboard reaches is never under the bar", async () => {
    const { row } = await show(
      <PageScreen name="Jobs">
        {long}
        <button className="shrink-0">Before</button>
        <button className="shrink-0">After</button>
        {long}
      </PageScreen>
    )
    const button = (name: string) => {
      const found = page.getByRole("button", { name }).element()
      if (!(found instanceof HTMLElement)) throw new Error(`no ${name}`)
      return found
    }
    // On the screen, but behind the bar: the browser alone sees no need to
    // scroll.
    await scrollBy(top(button("Before")) + 40)
    await scrollBy(-60)
    await expect.poll(() => top(row)).toBe(0)
    expect(top(button("Before"))).toBe(20)
    button("After").focus({ preventScroll: true })
    await userEvent.tab({ shift: true })
    expect(document.activeElement).toBe(button("Before"))
    await frames(4)
    expect(top(button("Before"))).toBeGreaterThanOrEqual(68)
  })
})

describe("the More page", () => {
  test("rows of 56px, the whole width of their card", async () => {
    const { main } = await show(hub)
    const links = [...main.querySelectorAll<HTMLElement>("li a")]
    expect(links).toHaveLength(5)
    for (const link of links) {
      const row = link.getBoundingClientRect()
      const card = link.closest('[data-slot="card"]')?.getBoundingClientRect()
      expect(row.height).toBeGreaterThanOrEqual(56)
      expect([row.left, row.right]).toEqual([card?.left, card?.right])
    }
  })

  test("a row's outline follows the card's corner, inside it", async () => {
    const { main } = await show(hub)
    const settings = main.querySelector<HTMLElement>('a[href="/more/settings"]')
    const last = main.querySelector<HTMLElement>(
      'a[href="/more/notifications"]'
    )
    if (!settings || !last) throw new Error("no rows")
    const card = getComputedStyle(slot(main, "card"))
    for (const [row, corner] of [
      [settings, "0px"],
      [last, card.borderBottomLeftRadius],
    ] as const) {
      row.focus()
      await userEvent.tab({ shift: true })
      await userEvent.tab()
      expect(document.activeElement).toBe(row)
      const style = getComputedStyle(row)
      expect([style.outlineStyle, style.outlineOffset]).toEqual([
        "solid",
        "-4px",
      ])
      expect(style.borderBottomLeftRadius).toBe(corner)
    }
  })

  test("large text: no name is cut, nothing sticks out", async () => {
    await page.viewport(360, 740)
    document.documentElement.style.fontSize = "32px"
    const { main } = await show(hub)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360)
    for (const name of main.querySelectorAll('[data-slot="item-title"]')) {
      expect(name.scrollHeight).toBeLessThanOrEqual(name.clientHeight)
      expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth)
    }
  })

  describe.each(["glass", "solid", "more contrast"] as const)(
    "as %s",
    (surfaces) => {
      test.each(["light", "dark"] as const)(
        "%s: every word and icon reads over the wallpaper",
        async (theme) => {
          if (surfaces === "solid")
            document.documentElement.dataset.surfaces = "solid"
          if (surfaces === "more contrast")
            await commands.emulateMedia({ contrast: "more" })
          const { main, row } = await show(hub)
          await inTheme(theme)
          await wallpaperReady()
          expect(await worstContrast(main)).toBeGreaterThanOrEqual(4.5)
          row.style.opacity = "0"
          expect(await coloursIn(row)).toBeGreaterThan(64)
        }
      )
    }
  )

  test("forced colours: the bar and Today's button have an edge", async () => {
    await commands.emulateMedia({ forcedColors: "active" })
    const { row } = await show(hub)
    expect(getComputedStyle(capsule(row).bar).outlineStyle).toBe("solid")
    const { control } = await show(today, "/")
    expect(getComputedStyle(control).outlineStyle).toBe("solid")
  })

  test("passes axe in both themes", async () => {
    const { main, row } = await show(hub)
    // Its parts: the test page has a <main> of its own around ours. The
    // whole page: e2e/a11y.spec.ts.
    for (const part of [row, ...main.querySelectorAll("section")])
      expect(await axeBoth(part)).toEqual({ light: [], dark: [] })
  })
})
