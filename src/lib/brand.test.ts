import { readFileSync } from "node:fs"
import { describe, expect, test } from "vite-plus/test"
import { THEME_COLOR } from "./brand"

describe("THEME_COLOR", () => {
  test("a hex color for each scheme", () => {
    expect(Object.keys(THEME_COLOR)).toEqual(["light", "dark"])
    for (const color of Object.values(THEME_COLOR))
      expect(color).toMatch(/^#[0-9a-f]{6}$/)
  })

  test("the page's stylesheet uses the same colors (src/styles/base.css)", () => {
    const css = readFileSync("src/styles/base.css", "utf8")
    expect(css).toContain(
      `light-dark(${THEME_COLOR.light}, ${THEME_COLOR.dark})`
    )
  })
})
