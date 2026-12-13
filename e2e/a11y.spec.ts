import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"

// CONSTRAINTS.md, accessibility: every screen, light and dark, has no axe
// violations and no incomplete ("needs review") results. All of axe's
// non-experimental rules run, best practices included. A new route fails
// the coverage test below until it is listed here with the status it
// answers.
const SCREENS: Record<string, number> = { "/": 200, "/no-such-page": 404 }
const THEMES = ["light", "dark"] as const

test("every route has an axe screen", () => {
  const tree = readFileSync("src/routeTree.gen.ts", "utf8")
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

for (const [path, status] of Object.entries(SCREENS)) {
  for (const colorScheme of THEMES) {
    test(`${path} (${colorScheme}): no axe violations or incomplete results`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme })
      const res = await page.goto(path)
      expect(res?.status()).toBe(status)
      await page.waitForLoadState("networkidle")
      const { violations, incomplete } = await new AxeBuilder({
        page,
      }).analyze()
      expect(findings(violations)).toEqual([])
      expect(findings(incomplete)).toEqual([])
    })
  }
}
