import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import type { ReactNode } from "react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import { createToastManager, Toaster } from "#/components/ui/toast"
import {
  axeBoth,
  coloursIn,
  finished,
  frames,
  inTheme,
  pointContrast,
  render,
  slot,
  transitions,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { Frame } from "./frame.tsx"
import { TABS } from "./places.ts"
import { TabScreen } from "./screen.tsx"
import { TabBar } from "./tab-bar.tsx"

// DN-14 T2: the floating tab bar (docs/design/tokens.md, Space and size: 60
// high, tabs 58 x 52 in a 4px rim, 26px icons, its bottom at max(16, safe
// area + 4)). Icons need 3:1 on whatever wallpaper is under the glass.

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 }

/** The bar at an address, or a whole screen when given one. */
async function at(path: string, screen: ReactNode = <TabBar />) {
  const show = () => screen
  const router = createRouter({
    routeTree: createRootRoute({ component: show, notFoundComponent: show }),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  await expect.poll(() => document.querySelector("nav")).toBeTruthy()
  // Drawn once: a transition starts from what was on the screen.
  await frames()
  const bar = slot(document.body, "tab-bar")
  const tabs = [...bar.querySelectorAll("a")]
  return { bar, tabs, lens: slot(bar, "tab-lens"), router }
}

/** Where the lens shows: its layer's box, cut by its clip-path. */
function lensBox(lens: HTMLElement) {
  const { left, top, right, bottom } = lens.getBoundingClientRect()
  const cut = getComputedStyle(lens).clipPath
  // As in CSS: a missing bottom is the top, a missing left is the right.
  const [t = NaN, r = t, b = t, l = r] = (
    /^inset\((.*?) round/.exec(cut)?.[1] ?? ""
  )
    .split(" ")
    .map(parseFloat)
  return [left + l, top + t, right - r, bottom - b].map(Math.round)
}

function box(el: Element) {
  const { left, top, right, bottom } = el.getBoundingClientRect()
  return [left, top, right, bottom].map(Math.round)
}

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

describe("TabBar", () => {
  test.each([
    { width: 400, insets: NO_INSETS, bottom: 16, middle: 200 },
    { width: 360, insets: NO_INSETS, bottom: 16, middle: 180 },
    // The phone's gesture bar, then its camera beside the bar.
    {
      width: 400,
      insets: { ...NO_INSETS, bottom: 20 },
      bottom: 24,
      middle: 200,
    },
    { width: 360, insets: { ...NO_INSETS, left: 48 }, bottom: 16, middle: 204 },
  ])(
    "$width px, safe area $insets: 298 x 60, $bottom from the bottom",
    async ({ width, insets, bottom, middle }) => {
      await page.viewport(width, 740)
      await commands.safeAreaInsets(insets)
      const { bar, tabs } = await at("/")
      const place = bar.getBoundingClientRect()
      expect([place.width, place.height]).toEqual([298, 60])
      expect(innerHeight - place.bottom).toBe(bottom)
      expect(place.left + place.width / 2).toBe(middle)
      tabs.forEach((tab, i) => {
        const { x, y, width, height } = tab.getBoundingClientRect()
        expect([x - place.x, y - place.y]).toEqual([4 + i * 58, 4])
        expect([width, height]).toEqual([58, 52])
        const icon = tab.querySelector("svg")?.getBoundingClientRect()
        expect([icon?.width, icon?.height]).toEqual([26, 26])
      })
    }
  )

  // It is fixed, so what sticks out can't be scrolled to (WCAG 1.4.4).
  test.each([
    { how: "text at 200%", width: 360, font: "32px" },
    { how: "text at 200%", width: 400, font: "32px" },
    { how: "a larger default font", width: 360, font: "22px" },
    { how: "a 400px phone zoomed to 200%", width: 200, font: "16px" },
  ])(
    "$how, $width px: every tab on the screen, the lens on its tab",
    async ({ width, font }) => {
      await page.viewport(width, 740)
      document.documentElement.style.fontSize = font
      const { tabs, lens } = await at("/deals")
      for (const tab of tabs) {
        const { left, right, width: wide } = tab.getBoundingClientRect()
        expect(left).toBeGreaterThanOrEqual(0)
        expect(right).toBeLessThanOrEqual(width)
        expect(wide).toBeGreaterThanOrEqual(24)
      }
      expect(lensBox(lens)).toEqual(tabs[4] && box(tabs[4]))
    }
  )

  test("five different icons", async () => {
    const { tabs } = await at("/")
    const icons = tabs.map((tab) => tab.querySelector("svg")?.innerHTML)
    expect(new Set(icons).size).toBe(5)
  })

  test("glass, round, above the content and below a sheet", async () => {
    const { bar } = await at("/")
    const style = getComputedStyle(bar)
    expect(style.backdropFilter).toContain("blur")
    expect(parseFloat(style.borderTopLeftRadius)).toBeGreaterThanOrEqual(30)
    expect(style.zIndex).toBe("10")
  })

  test("the lens sits on the tab you're at, with that tab's icon filled", async () => {
    for (const [i, { to }] of TABS.entries()) {
      const { tabs, lens } = await at(to)
      const tab = tabs[i]
      if (!tab) throw new Error(`no tab ${i}`)
      await finished(lens)
      expect(tab.getAttribute("aria-current")).toBe("page")
      expect(lensBox(lens)).toEqual(box(tab))
      const icons = lens.querySelectorAll("svg")
      const icon = tab.querySelector("svg")
      if (!icon || !icons[i]) throw new Error("no icon")
      expect(box(icons[i])).toEqual(box(icon))
      // Filled, not the same outline again.
      expect(icons[i].innerHTML).not.toBe(icon.innerHTML)
    }
  })

  test("a page that is no tab has no lens", async () => {
    const { lens } = await at("/more/jobs")
    expect(getComputedStyle(lens).display).toBe("none")
  })

  test("it slides to the next tab in 300ms on --ease-drawer", async () => {
    const { tabs, lens, router } = await at("/")
    await router.navigate({ to: "/deals" })
    await expect.poll(() => tabs[4]?.getAttribute("aria-current")).toBe("page")
    expect(transitions(lens)).toEqual([
      {
        property: "clip-path",
        duration: 300,
        easing: "cubic-bezier(0.32, 0.72, 0, 1)",
      },
    ])
    await finished(lens)
    expect(lensBox(lens)).toEqual(tabs[4] && box(tabs[4]))
  })

  test("under reduced motion it is on the next tab at once", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    const { tabs, lens, router } = await at("/")
    await router.navigate({ to: "/deals" })
    await expect.poll(() => tabs[4]?.getAttribute("aria-current")).toBe("page")
    expect(lens.getAnimations()).toEqual([])
    expect(lensBox(lens)).toEqual(tabs[4] && box(tabs[4]))
  })

  test("a focused tab shows our whole outline, beside the lens too", async () => {
    const { tabs, lens } = await at("/")
    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement).toBe(tabs[1])
    const style = getComputedStyle(tabs[1] ?? lens)
    expect([style.outlineStyle, style.outlineWidth]).toEqual(["solid", "2px"])
    // Drawn over the lens on the tab before it, not under.
    expect(Number(style.zIndex)).toBeGreaterThan(
      Number(getComputedStyle(lens).zIndex) || 0
    )
  })

  describe.each(["glass", "solid", "more contrast"] as const)(
    "as %s",
    (surfaces) => {
      test.each(["light", "dark"] as const)(
        "%s: every icon reads at 3:1 over the wallpaper",
        async (theme) => {
          if (surfaces === "solid")
            document.documentElement.dataset.surfaces = "solid"
          if (surfaces === "more contrast")
            await commands.emulateMedia({ contrast: "more" })
          const { bar, tabs, lens } = await at("/approve")
          await inTheme(theme)
          await wallpaperReady()
          for (const tab of tabs) {
            // Its own icon is under the lens: the lens has the filled one.
            if (tab.getAttribute("aria-current")) continue
            expect(await worstContrast(tab)).toBeGreaterThanOrEqual(3)
          }
          const chosen = lens.children[2]
          if (!(chosen instanceof HTMLElement)) throw new Error("no icon")
          expect(await worstContrast(chosen)).toBeGreaterThanOrEqual(3)
          bar.style.opacity = "0"
          expect(await coloursIn(bar)).toBeGreaterThan(64)
        }
      )
    }
  )

  test("under forced colours the bar has an edge, and the lens still shows", async () => {
    await commands.emulateMedia({ forcedColors: "active" })
    const { bar, lens } = await at("/")
    expect(getComputedStyle(bar).outlineStyle).toBe("solid")
    const chosen = lens.children[0]
    if (!(chosen instanceof HTMLElement)) throw new Error("no icon")
    expect(await worstContrast(chosen)).toBeGreaterThanOrEqual(3)
    // Inside the first tab and the second, clear of both icons.
    expect(await pointContrast(bar, [12, 30], [70, 30])).toBeGreaterThanOrEqual(
      3
    )
  })

  test("passes axe in both themes", async () => {
    const { bar } = await at("/")
    expect(await axeBoth(bar)).toEqual({ light: [], dark: [] })
  })
})

describe("the page around it", () => {
  const manager = createToastManager()
  afterEach(() => manager.close())

  const long = (
    <Toaster toastManager={manager}>
      <Frame>
        <TabScreen name="Leads">
          <button className="self-start">First</button>
          <div className="h-[1500px] shrink-0" />
          <button className="self-start">Last</button>
        </TabScreen>
      </Frame>
    </Toaster>
  )
  const last = () => page.getByRole("button", { name: "Last" }).element()

  test("the skip link shows whole, with our outline, once it has focus", async () => {
    await commands.safeAreaInsets({ ...NO_INSETS, top: 48 })
    await at("/leads", long)
    const skip = page.getByRole("link", { name: "Skip to content" }).element()
    expect(skip.getBoundingClientRect().bottom).toBeLessThanOrEqual(0)
    await userEvent.tab()
    expect(document.activeElement).toBe(skip)
    await finished(skip)
    expect(skip.getBoundingClientRect().top).toBe(60)
    expect(getComputedStyle(skip).zIndex).toBe("70")
    const { outlineStyle, outlineWidth } = getComputedStyle(skip)
    expect([outlineStyle, outlineWidth]).toEqual(["solid", "2px"])
  })

  test("the last control of a long page scrolls clear of the bar", async () => {
    await commands.safeAreaInsets({ ...NO_INSETS, bottom: 20 })
    const { bar } = await at("/leads", long)
    scrollTo(0, document.documentElement.scrollHeight)
    await frames()
    expect(last().getBoundingClientRect().bottom).toBeLessThan(
      bar.getBoundingClientRect().top
    )
  })

  test("a toast rests 12px above the bar, and a focused control above both", async () => {
    await commands.safeAreaInsets({ ...NO_INSETS, bottom: 20 })
    const { bar } = await at("/leads", long)
    void manager.add({ title: "Offer removed.", timeout: 0 })
    await expect
      .poll(() => document.querySelector('[data-slot="toast"]'))
      .toBeTruthy()
    await frames()
    const toast = slot(document.body, "toast")
    await finished(toast)
    const { top, bottom } = toast.getBoundingClientRect()
    expect(bar.getBoundingClientRect().top - bottom).toBeCloseTo(12, 0)
    await userEvent.click(page.getByRole("button", { name: "First" }))
    await userEvent.tab()
    expect(document.activeElement).toBe(last())
    await frames()
    expect(last().getBoundingClientRect().bottom).toBeLessThanOrEqual(top)
  })
})
