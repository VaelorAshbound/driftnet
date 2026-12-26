import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"
import { SCREENS } from "./screens"

// CONSTRAINTS.md, accessibility: every screen, light and dark, has no axe
// violations and no incomplete ("needs review") results. All of axe's
// non-experimental rules run, best practices included. Each screen has its
// own title, so a screen reader announces which page it is (WCAG 2.4.2,
// which axe can't judge). A new route fails the coverage test below until
// screens.ts lists it with the status and title it answers.
const THEMES = ["light", "dark"] as const

test("every route has an axe screen", () => {
  const tree = readFileSync(
    new URL("../src/routeTree.gen.ts", import.meta.url),
    "utf8"
  )
  const block = /interface FileRoutesByFullPath \{([^}]*)\}/.exec(tree)?.[1]
  const routes = [...(block ?? "").matchAll(/'([^']+)':/g)].map((m) =>
    // A folder's own page is listed as "/more/"; its address is "/more".
    m[1]
      ?.replace(/(.)\/$/, "$1")
      .replace("settings/$section", "settings/identity")
      .replace("$leadId", "0193c7d2-8a4e-7c31-9b52-6f0d3e1a7b48")
  )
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
      // /sign-in: Turnstile's frame isn't ours to judge, and it keeps the
      // network busy for good.
      await page.route("https://challenges.cloudflare.com/**", (route) =>
        route.abort()
      )
      const res = await page.goto(path)
      expect(res?.status()).toBe(status)
      // Already in the server's HTML: right before any script runs.
      expect(await res?.text()).toContain(`<title>${title}</title>`)
      await page.waitForLoadState("networkidle")
      await expect(page).toHaveTitle(title)
      // The page really is in this theme (src/styles/app.css colors the
      // page per scheme; this keeps the dark run honest).
      const dark = await page.evaluate(
        () => matchMedia("(prefers-color-scheme: dark)").matches
      )
      expect(dark).toBe(colorScheme === "dark")
      // The screen itself, not the error card in its place, which passes
      // axe too: this also runs against the live app after a deploy.
      await expect(page.getByText(/didn't load$/)).toHaveCount(0)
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
  await page.getByRole("link", { name: "Go to Today" }).click()
  await expect(page).toHaveURL("/")
  await expect(page).toHaveTitle(SCREENS["/"]?.title ?? "")
})
