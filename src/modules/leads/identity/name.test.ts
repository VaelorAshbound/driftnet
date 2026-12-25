import { describe, expect, test } from "vite-plus/test"
import { tidyName } from "./name.ts"

describe("tidyName", () => {
  test.each([
    ["Larkhaven Bakery", "larkhaven bakery"],
    ["  LARKHAVEN\n bakery ", "larkhaven bakery"],
    ["The Larkhaven Bakery, Inc.", "larkhaven bakery"],
    ["Larkhaven Bakery Pty Ltd", "larkhaven bakery"],
    ["Lark & Haven", "lark and haven"],
    ["Lark and Haven", "lark and haven"],
    ["Café Larkhaven", "cafe larkhaven"],
    ["Cafe\u0301 Larkhaven", "cafe larkhaven"],
    ["Lark's Haven", "larks haven"],
    ["Lark’s Haven", "larks haven"],
    ["Ｌａｒｋｈａｖｅｎ", "larkhaven"],
    // Left whole: their marks and syllables are letters.
    ["हिन्दी", "हिन्दी"],
    ["한국", "한국"],
  ])("%j is %j", (given, tidy) => {
    expect(tidyName(given)).toBe(tidy)
  })

  test("a name that is only a legal form stays", () => {
    expect(tidyName("The Limited")).toBe("limited")
    expect(tidyName("Co")).toBe("co")
  })

  test.each(["", "!!!", "Confidential", "Stealth Startup", "N/A", "unknown"])(
    "%j names nobody",
    (given) => {
      expect(tidyName(given)).toBeNull()
    }
  )
})
