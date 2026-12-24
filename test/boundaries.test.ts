// The module-direction rules come from CAPABILITY-MAP.md
// (.dependency-cruiser.cjs). These tests pin how the map is read, so a
// change to the table's format can't silently drop every rule.
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { describe, expect, test } from "vite-plus/test"
import { MODULE_IDS } from "#/modules/foundation/personal-data.ts"

type ModuleMap = {
  readModuleMap: (text: string) => Map<string, string[]>
  allowedFrom: (map: Map<string, string[]>, id: string) => Set<string>
}
const require = createRequire(import.meta.url)
const lib = require("../scripts/lib/module-map.cjs") as ModuleMap
const config = require("../.dependency-cruiser.cjs") as {
  forbidden: {
    name: string
    from: { path?: string; pathNot?: string | string[] }
    to: { path?: string; pathNot?: string | string[] }
  }[]
}
const map = lib.readModuleMap(readFileSync("CAPABILITY-MAP.md", "utf8"))

describe("module boundaries from CAPABILITY-MAP.md", () => {
  test("reads all 14 modules", () => {
    expect(map.size).toBe(14)
    expect(map.get("foundation")).toEqual([])
    expect(map.get("scoring")).toEqual(["leads", "audit", "contacts"])
  })

  test("a module may use what it depends on, through any depth", () => {
    const radar = lib.allowedFrom(map, "radar")
    expect(radar.has("foundation")).toBe(true)
    expect(radar.has("outreach")).toBe(true)
  })

  test("the direction never points backward", () => {
    expect(lib.allowedFrom(map, "leads").has("outreach")).toBe(false)
    expect(lib.allowedFrom(map, "foundation").size).toBe(0)
  })

  test("there is one direction rule per module, plus the shared rules", () => {
    const names = config.forbidden.map((r) => r.name)
    expect(names.filter((n) => n.startsWith("module-direction-"))).toHaveLength(
      14
    )
    expect(names).toEqual(
      expect.arrayContaining([
        "no-module-internals",
        "no-circular",
        "not-to-dev-dep",
      ])
    )
  })
})

describe("a contract ships to the browser", () => {
  const rule = config.forbidden.find(
    (r) => r.name === "contract-is-for-the-browser"
  )
  const from = new RegExp(rule?.from.path ?? "$never")
  const allowed = (path: string) =>
    !new RegExp(rule?.to.path ?? "$never").test(path) ||
    [rule?.to.pathNot ?? []]
      .flat()
      .some((pattern) => new RegExp(pattern).test(path))

  test("the rule covers every module's contract", () => {
    expect(from.test("src/modules/leads/contract.ts")).toBe(true)
    expect(from.test("src/modules/leads/contract.test.ts")).toBe(false)
  })

  test.each([
    "src/lib/page.ts",
    "src/modules/foundation/contract.ts",
    "node_modules/.pnpm/zod@4.6.7/node_modules/zod/index.d.cts",
    "node_modules/.pnpm/@orpc+contract@1.17.4/node_modules/@orpc/contract/dist/index.d.ts",
  ])("it may import %s", (path) => {
    expect(allowed(path)).toBe(true)
  })

  test.each([
    "src/modules/foundation/index.ts",
    "src/modules/leads/schema.ts",
    "src/server/api.ts",
    "void/db",
    "node_modules/.pnpm/@orpc+server@1.17.4/node_modules/@orpc/server/dist/index.d.ts",
  ])("it may not import %s", (path) => {
    expect(allowed(path)).toBe(false)
  })
})

describe("the legal name is for pipeline", () => {
  const rules = config.forbidden.filter((rule) =>
    ["legal-name-is-for-pipeline", "app-uses-module-entry-points"].includes(
      rule.name
    )
  )
  const hits = (patterns: string | string[] | undefined, path: string) =>
    [patterns ?? []].flat().some((pattern) => new RegExp(pattern).test(path))
  /** As dependency-cruiser reads a rule. */
  const isRefused = (from: string) =>
    rules.some((rule) => {
      const legal = "src/modules/foundation/legal.ts"
      const starts = !rule.from.path || hits(rule.from.path, from)
      return (
        starts &&
        !hits(rule.from.pathNot, from) &&
        hits(rule.to.path, legal) &&
        !hits(rule.to.pathNot, legal)
      )
    })

  test("pipeline may read it, and the owner's own form", () => {
    expect(isRefused("src/modules/pipeline/contract-pdf.ts")).toBe(false)
    expect(isRefused("src/modules/foundation/api/router.ts")).toBe(false)
  })

  test.each([
    "src/modules/foundation/index.ts",
    "src/modules/foundation/settings/settings.ts",
    "src/modules/outreach/mail.ts",
    "src/modules/proof-pages/page.ts",
    "src/routes/_app/more/settings.tsx",
    "src/server/api.ts",
  ])("%s may not", (from) => {
    expect(isRefused(from)).toBe(true)
  })
})

test("MODULE_IDS (personal-data inventory) matches CAPABILITY-MAP.md", () => {
  expect([...MODULE_IDS].sort()).toEqual([...map.keys()].sort())
})
