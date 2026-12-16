import { describe, expect, test } from "vite-plus/test"
import { keepDigits } from "./code-input"

describe("keepDigits", () => {
  test.each([
    ["204816", "204816"],
    ["204 816", "204816"],
    ["204-816", "204816"],
    ["2048169", "204816"],
    ["Your code is 204 816.", "204816"],
    ["abc", ""],
    ["", ""],
  ])("%j becomes %j", (typed, kept) => {
    const input = { value: typed }
    keepDigits(input, 6)
    expect(input.value).toBe(kept)
  })

  test("a clean value is not set again, so the cursor stays", () => {
    const input = Object.freeze({ value: "2048" })
    expect(() => keepDigits(input, 6)).not.toThrow()
  })
})
