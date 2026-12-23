import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import { createToastManager, Toaster } from "#/components/ui/toast"
import {
  axeBoth,
  finished,
  frames,
  inTheme,
  pointContrast,
  render,
  slot,
  worstContrast,
} from "#test/browser/harness.ts"
import { Frame } from "./frame.tsx"
import { TabScreen } from "./screen.tsx"

// DN-14 T3: the menu of the Columns layout (docs/design/screens.md §1). It
// replaces the tab bar from 1024px: 72px of icons, and names from 1280px.

const TABS = ["Today", "Leads", "Approve", "Inbox", "Deals"]
const MORE = [
  "Settings",
  "Sign-in and devices",
  "Notifications",
  "Jobs",
  "Costs",
]
const manager = createToastManager()

/** The whole frame at an address, in a window of this size. */
async function at(path: string, width: number, height = 800) {
  await page.viewport(width, height)
  const show = () => (
    <Toaster toastManager={manager}>
      <Frame>
        <TabScreen name="Leads">
          <button>In the screen</button>
        </TabScreen>
      </Frame>
    </Toaster>
  )
  const router = createRouter({
    routeTree: createRootRoute({ component: show, notFoundComponent: show }),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  await expect.poll(() => document.querySelector("nav")).toBeTruthy()
  await frames()
  const menu = slot(document.body, "menu")
  return { menu, rows: [...menu.querySelectorAll("a")] }
}

const seen = (el: Element) => el.checkVisibility()
const label = (row: Element) => {
  const text = row.querySelector("span")
  if (!text) throw new Error("no label")
  return text
}

afterEach(async () => {
  await commands.safeAreaInsets({ top: 0, right: 0, bottom: 0, left: 0 })
  manager.close()
  await commands.emulateMedia({
    forcedColors: "none",
    contrast: "no-preference",
  })
  await page.viewport(400, 869)
  await inTheme("light")
})

describe("Menu", () => {
  test.each([
    { width: 400, menu: false },
    { width: 1023, menu: false },
    { width: 1024, menu: true },
    { width: 1920, menu: true },
  ])("$width px: one navigation, never both", async ({ width, menu }) => {
    const shown = await at("/leads", width)
    expect(seen(shown.menu)).toBe(menu)
    expect(seen(slot(document.body, "tab-bar"))).toBe(!menu)
    expect(page.getByRole("navigation").elements()).toHaveLength(1)
  })

  test("from 1280px: 248px of names, 16px from the top and the bottom", async () => {
    const { menu, rows } = await at("/leads", 1280)
    const { left, top, width, bottom } = menu.getBoundingClientRect()
    expect([left, top, width, innerHeight - bottom]).toEqual([32, 16, 248, 16])
    expect(rows.map((row) => row.textContent)).toEqual([...TABS, ...MORE])
    for (const [i, row] of rows.entries()) {
      expect(row.getBoundingClientRect().height).toBe(i < 5 ? 48 : 44)
      expect(label(row).getBoundingClientRect().width).toBeGreaterThan(30)
      expect(label(row).scrollWidth).toBeLessThanOrEqual(label(row).clientWidth)
    }
    // Not links yet, and they say so.
    for (const name of ["Proof pages", "Public audit"])
      await expect
        .element(page.getByRole("listitem").filter({ hasText: name }))
        .toHaveTextContent(`${name}Coming`)
  })

  test("1024 to 1279px: 72px of icons that keep their names", async () => {
    for (const width of [1024, 1279]) {
      const { menu, rows } = await at("/leads", width)
      expect(menu.getBoundingClientRect().width).toBe(72)
      for (const [i, name] of [...TABS, ...MORE].entries()) {
        const row = page.getByRole("link", { name, exact: true }).element()
        expect(row).toBe(rows[i])
        const { width: wide, height } = row.getBoundingClientRect()
        expect(Math.min(wide, height)).toBeGreaterThanOrEqual(44)
        // For a screen reader only: nothing to read on the screen.
        expect(label(row).getBoundingClientRect().width).toBe(1)
      }
      expect(page.getByText("Proof pages").elements().some(seen)).toBe(false)
    }
  })

  // WCAG 2.5.7: pulling down needs a finger that can drag.
  test.each([
    { width: 1024, named: 1 },
    { width: 1280, named: 60 },
  ])(
    "$width px: Refresh is at its end, apart from the places",
    async ({ width, named }) => {
      const { menu, rows } = await at("/leads", width)
      const refresh = slot(menu, "menu-refresh")
      await expect
        .element(page.elementLocator(refresh))
        .toHaveAccessibleName("Refresh")
      const box = refresh.getBoundingClientRect()
      const last = rows.at(-1)?.getBoundingClientRect()
      expect([box.left, box.width, box.height]).toEqual([
        last?.left,
        last?.width,
        44,
      ])
      expect(box.top).toBeGreaterThan(last?.bottom ?? NaN)
      // Its name can be read from 1280px, like those of the places.
      const { width: wide } = label(refresh).getBoundingClientRect()
      expect(wide > 1).toBe(named > 1)
      // Nothing of the menu is cut in a window this high, so it isn't a
      // scroll box, in which axe can't judge text.
      expect(getComputedStyle(menu).overflowY).toBe("visible")
      // As far from the end as the first row from the top.
      const panel = menu.getBoundingClientRect()
      const first = rows[0]?.getBoundingClientRect()
      expect(panel.bottom - box.bottom).toBeCloseTo(
        (first?.top ?? NaN) - panel.top,
        1
      )
    }
  )

  test.each([600, 730, 783, 785])(
    "%d px high, with a phone's safe areas: Refresh can be reached whole",
    async (height) => {
      const insets = { top: 40, right: 0, bottom: 30, left: 48 }
      await commands.safeAreaInsets(insets)
      const { menu } = await at("/leads", 1280, height)
      const refresh = slot(menu, "menu-refresh")
      refresh.scrollIntoView({ block: "nearest" })
      await frames()
      expect(refresh.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        menu.getBoundingClientRect().bottom
      )
    }
  )

  test("ten different icons, filled for the place you're at", async () => {
    const { rows } = await at("/more/jobs", 1280)
    const icons = rows.map((row) => row.querySelector("svg")?.innerHTML)
    expect(new Set(icons).size).toBe(10)
    const other = await at("/more/costs", 1280)
    const changed = other.rows.flatMap((row, i) =>
      row.querySelector("svg")?.innerHTML === icons[i] ? [] : [row.textContent]
    )
    expect(changed).toEqual(["Jobs", "Costs"])
  })

  test.each(["light", "dark"] as const)(
    "%s: a solid panel, and a tint on the row you're at only",
    async (theme) => {
      const { menu, rows } = await at("/leads", 1280)
      await inTheme(theme)
      const fill = (el: Element) => getComputedStyle(el).backgroundColor
      expect(fill(menu)).toBe(
        theme === "light" ? "rgb(255, 255, 255)" : "rgb(28, 29, 34)"
      )
      expect(getComputedStyle(menu).backdropFilter).toBe("none")
      const [today, leads, ...others] = rows.map(fill)
      expect(leads).toMatch(/ \/ 0\.16\)$/)
      expect(new Set([today, ...others])).toEqual(new Set(["rgba(0, 0, 0, 0)"]))
    }
  )

  describe.each(["no-preference", "more"] as const)(
    "contrast: %s",
    (contrast) => {
      test.each(["light", "dark"] as const)(
        "%s: every name reads at 4.5:1, every icon at 3:1",
        async (theme) => {
          await commands.emulateMedia({ contrast })
          const { menu, rows } = await at("/leads", 1280)
          await inTheme(theme)
          const unclear: string[] = []
          for (const text of menu.querySelectorAll<HTMLElement>("span, h2")) {
            const ratio = await worstContrast(text)
            if (ratio < 4.5) unclear.push(`${text.textContent}: ${ratio}`)
          }
          expect(unclear).toEqual([])
          // The icons alone, as the narrow menu shows them.
          await page.viewport(1024, 800)
          for (const row of rows)
            expect(await worstContrast(row)).toBeGreaterThanOrEqual(3)
        }
      )
    }
  )

  test("under forced colours: an edge, and the chosen row stands out", async () => {
    await commands.emulateMedia({ forcedColors: "active" })
    const { menu, rows } = await at("/leads", 1280)
    expect(getComputedStyle(menu).outlineStyle).toBe("solid")
    const chosen = rows[1]
    if (!chosen) throw new Error("no row")
    expect(chosen.getAttribute("aria-current")).toBe("page")
    expect(await worstContrast(label(chosen))).toBeGreaterThanOrEqual(4.5)
    // Inside the first row and the second, right of both names.
    const x = 200
    const y = (row: Element) =>
      row.getBoundingClientRect().top - menu.getBoundingClientRect().top + 24
    const first = rows[0]
    if (!first) throw new Error("no row")
    expect(
      await pointContrast(menu, [x, y(first)], [x, y(chosen)])
    ).toBeGreaterThanOrEqual(3)
  })

  test.each([1024, 1280])(
    "%d px, a short window: the keyboard reaches every row, whole",
    async (width) => {
      const { menu, rows } = await at("/leads", width, 400)
      // Past the skip link and Refresh.
      await userEvent.tab()
      await userEvent.tab()
      for (const row of rows) {
        await userEvent.tab()
        expect(document.activeElement).toBe(row)
        await finished(row)
        const box = row.getBoundingClientRect()
        const panel = menu.getBoundingClientRect()
        // The outline is 2px wide, 2px out.
        expect(box.top - 4).toBeGreaterThanOrEqual(panel.top)
        expect(box.bottom + 4).toBeLessThanOrEqual(panel.bottom)
        expect(box.left - 4).toBeGreaterThanOrEqual(panel.left)
        const { outlineStyle, outlineWidth } = getComputedStyle(row)
        expect([outlineStyle, outlineWidth]).toEqual(["solid", "2px"])
      }
      // Then Refresh, whole too.
      await userEvent.tab()
      const refresh = slot(menu, "menu-refresh")
      expect(document.activeElement).toBe(refresh)
      await finished(refresh)
      expect(refresh.getBoundingClientRect().bottom + 4).toBeLessThanOrEqual(
        menu.getBoundingClientRect().bottom
      )
      await userEvent.tab()
      expect(document.activeElement?.textContent).toBe("In the screen")
    }
  )

  test.each([600, 700, 730])(
    "%d px high, beside a camera and above a gesture bar: no row is cut",
    async (height) => {
      const insets = { top: 40, right: 0, bottom: 30, left: 48 }
      await commands.safeAreaInsets(insets)
      const { menu, rows } = await at("/leads", 1280, height)
      const panel = menu.getBoundingClientRect()
      expect([panel.left, panel.top, height - panel.bottom]).toEqual([
        64, 56, 46,
      ])
      const last = [...menu.querySelectorAll("li")].at(-1)
      last?.scrollIntoView({ block: "nearest" })
      await frames()
      expect(last?.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        panel.bottom
      )
      expect(rows).toHaveLength(10)
    }
  )

  test("a toast rests 16px from the edge: there is no tab bar to clear", async () => {
    await at("/leads", 1280)
    void manager.add({ title: "Offer removed.", timeout: 0 })
    await expect
      .poll(() => document.querySelector('[data-slot="toast"]'))
      .toBeTruthy()
    await frames()
    const toast = slot(document.body, "toast")
    await finished(toast)
    const { bottom } = toast.getBoundingClientRect()
    expect(innerHeight - bottom).toBeCloseTo(16, 0)
  })

  test.each([1024, 1280])("%d px: passes axe in both themes", async (width) => {
    const { menu } = await at("/leads", width)
    expect(await axeBoth(menu)).toEqual({ light: [], dark: [] })
  })
})
