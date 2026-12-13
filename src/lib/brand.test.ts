import { describe, expect, test } from "vite-plus/test"
import { THEME_COLOR } from "./brand"

describe("THEME_COLOR", () => {
  test("a hex color for each scheme", () => {
    expect(Object.keys(THEME_COLOR)).toEqual(["light", "dark"])
    for (const color of Object.values(THEME_COLOR))
      expect(color).toMatch(/^#[0-9a-f]{6}$/)
  })
})
