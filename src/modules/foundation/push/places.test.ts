import { readFileSync } from "node:fs"
import { describe, expect, test } from "vite-plus/test"
import { isPlace, PLACES } from "./places.ts"

describe("where a notification may lead", () => {
  test("every page of the app, and no other", () => {
    const tree = readFileSync("src/routeTree.gen.ts", "utf8")
    const listed = /interface FileRoutesByTo \{([^}]*)\}/.exec(tree)?.[1] ?? ""
    const pages = [...listed.matchAll(/'([^']+)': typeof App/g)].map(
      ([, path = ""]) => path
    )
    expect(new Set<string>(PLACES)).toEqual(new Set(pages))
  })

  test.each([
    ["/", true],
    ["/more/jobs/01a2aa79-edda-7a9d-b535-5a796ac01fc1", true],
    ["/more/settings/offers", true],
    ["/more/jobs/", false],
    ["/more/jobs/a/b", false],
    ["/sign-in", false],
    ["/api/health", false],
    ["//example.com", false],
    ["/leads?next=//example.com", false],
    ["https://example.com/", false],
    ["/leads\n", false],
  ])("%j: %s", (path, is) => {
    expect(isPlace(path)).toBe(is)
  })
})
