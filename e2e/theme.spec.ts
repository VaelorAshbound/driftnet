import { expect, test, type Page } from "@playwright/test"
import { THEME_COLOR } from "../src/lib/brand"
import { THEME_KEY } from "../src/lib/theme"

// DN-13 T2: the stored theme is on <html> before anything is drawn. The
// class is read the moment <body> is parsed, before the first paint, so a
// theme put on later (by React, after hydration) fails here.
async function load(
  page: Page,
  stored: string | null,
  system: "light" | "dark"
) {
  await page.emulateMedia({ colorScheme: system })
  await page.addInitScript(
    ([key, value]) => {
      if (value === null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
      const seen = { atBody: "", csp: [] as string[] }
      Object.assign(window, { __theme: seen })
      document.addEventListener("securitypolicyviolation", (e) => {
        seen.csp.push(`${e.violatedDirective} ${e.blockedURI}`)
      })
      new MutationObserver((_, observer) => {
        if (!document.body) return
        seen.atBody = document.documentElement.className
        observer.disconnect()
      }).observe(document, { childList: true, subtree: true })
    },
    [THEME_KEY, stored] as const
  )
  const errors: string[] = []
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") errors.push(m.text())
  })
  page.on("pageerror", (e) => errors.push(String(e)))
  await page.goto("/")
  await page.waitForLoadState("networkidle")
  return page.evaluate(
    (errors) => ({
      ...window.__theme,
      now: document.documentElement.className,
      page: getComputedStyle(document.documentElement).backgroundColor,
      // What the browser uses: the first theme-color tag whose media
      // matches (or has none).
      statusBar: [...document.querySelectorAll('meta[name="theme-color"]')]
        .find(
          (m) =>
            !m.getAttribute("media") ||
            matchMedia(m.getAttribute("media") ?? "").matches
        )
        ?.getAttribute("content"),
      tags: document.querySelectorAll('meta[name="theme-color"]').length,
      errors,
    }),
    errors
  )
}

const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(", ")})`

for (const { stored, system, want, tags } of [
  {
    stored: null,
    system: "light",
    want: "light",
    tags: 2,
  },
  {
    stored: "system",
    system: "dark",
    want: "dark",
    tags: 2,
  },
  {
    stored: "light",
    system: "dark",
    want: "light",
    tags: 3,
  },
  {
    stored: "dark",
    system: "light",
    want: "dark",
    tags: 3,
  },
] as const) {
  test(`stored ${stored}, system ${system}: ${want} from the first paint`, async ({
    page,
  }) => {
    const seen = await load(page, stored, system)
    expect(seen).toEqual({
      atBody: want,
      now: want,
      csp: [],
      page: rgb(THEME_COLOR[want]),
      statusBar: THEME_COLOR[want],
      // Chosen: one tag of ours in front of the root route's two, which
      // React must not copy again while hydrating.
      tags,
      errors: [],
    })
  })
}

test("system mode follows the system's change without a reload", async ({
  page,
}) => {
  await load(page, "system", "light")
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(page.locator("html")).toHaveClass("dark")
})

test("a theme chosen in another tab applies here", async ({ page }) => {
  await load(page, "system", "light")
  const other = await page.context().newPage()
  await other.goto("/")
  await other.evaluate((key) => localStorage.setItem(key, "dark"), THEME_KEY)
  await expect(page.locator("html")).toHaveClass("dark")
  // Our tag is first, so the status bar turns dark under a light system.
  await expect(
    page.locator('meta[name="theme-color"]').first()
  ).toHaveAttribute("content", THEME_COLOR.dark)
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(3)
})

declare global {
  interface Window {
    __theme: { atBody: string; csp: string[] }
  }
}
