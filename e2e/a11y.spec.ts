import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"

// CONSTRAINTS.md, accessibility: every screen, light and dark, has no axe
// violations and no incomplete ("needs review") results. All of axe's
// non-experimental rules run, best practices included. Each screen has its
// own title, so a screen reader announces which page it is (WCAG 2.4.2,
// which axe can't judge). A new route fails the coverage test below until
// it is listed here with the status and title it answers.
const SCREENS: Record<string, { status: number; title: string }> = {
  "/": { status: 200, title: "Driftnet" },
  "/no-such-page": { status: 404, title: "Page not found · Driftnet" },
  // DN-7, in production since DN-32 (shows this device's readings only).
  "/dev/device": { status: 200, title: "Device · Driftnet" },
  // DN-9: the push spike page (renders in the browser: "data-only").
  "/spike/push": { status: 200, title: "Push test · Driftnet" },
  // DN-11: the design prototype is dev only, so the build answers 404
  // (e2e/prototype.spec.ts checks that nothing of it ships).
  "/prototypes/shell": { status: 404, title: "Page not found · Driftnet" },
}
const THEMES = ["light", "dark"] as const

test("every route has an axe screen", () => {
  const tree = readFileSync(
    new URL("../src/routeTree.gen.ts", import.meta.url),
    "utf8"
  )
  const block = /interface FileRoutesByFullPath \{([^}]*)\}/.exec(tree)?.[1]
  const routes = [...(block ?? "").matchAll(/'([^']+)':/g)].map((m) => m[1])
  expect(routes.length).toBeGreaterThan(0)
  expect(Object.keys(SCREENS)).toEqual(expect.arrayContaining(routes))
})

type Result = Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"][number]

// One line per finding: rule id and the elements it hit.
function findings(results: Result[]): string[] {
  return results.map(
    (r) => `${r.id}: ${r.nodes.map((n) => n.target.join(" ")).join(" | ")}`
  )
}

for (const [path, { status, title }] of Object.entries(SCREENS)) {
  for (const colorScheme of THEMES) {
    test(`${path} (${colorScheme}): no axe violations or incomplete results`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme })
      const res = await page.goto(path)
      expect(res?.status()).toBe(status)
      // Already in the server's HTML: right before any script runs.
      expect(await res?.text()).toContain(`<title>${title}</title>`)
      await page.waitForLoadState("networkidle")
      await expect(page).toHaveTitle(title)
      // The page really is in this theme (src/styles/base.css colors the
      // page per scheme; this keeps the dark run honest).
      const dark = await page.evaluate(
        () => matchMedia("(prefers-color-scheme: dark)").matches
      )
      expect(dark).toBe(colorScheme === "dark")
      const { violations, incomplete } = await new AxeBuilder({
        page,
      }).analyze()
      expect(findings(violations)).toEqual([])
      expect(findings(incomplete)).toEqual([])
    })
  }
}

test("leaving the 404 page brings the home page's title back", async ({
  page,
}) => {
  await page.goto("/no-such-page")
  await page.waitForLoadState("networkidle")
  await page.getByRole("link", { name: "Back to Driftnet" }).click()
  await expect(page).toHaveURL("/")
  await expect(page).toHaveTitle(SCREENS["/"]?.title ?? "")
})
