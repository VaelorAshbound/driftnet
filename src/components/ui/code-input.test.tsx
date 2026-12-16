import { describe, expect, test } from "vite-plus/test"
import { codeHandlers } from "./code-input"

describe("a change keeps the digits", () => {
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
    codeHandlers(6).onChange({ currentTarget: input })
    expect(input.value).toBe(kept)
  })

  test("the caller's onChange gets the clean code", () => {
    const seen: string[] = []
    const { onChange } = codeHandlers(
      6,
      (event: { currentTarget: { value: string } }) =>
        seen.push(event.currentTarget.value)
    )
    onChange({ currentTarget: { value: "204 816" } })
    expect(seen).toEqual(["204816"])
  })

  test("a clean value is not set again, so the cursor stays", () => {
    const input = Object.freeze({ value: "2048" })
    expect(() =>
      codeHandlers(6).onChange({ currentTarget: input })
    ).not.toThrow()
  })
})

describe("a typed key that is blocked", () => {
  const at = (value: string, from: number, to = from) => ({
    value,
    selectionStart: from,
    selectionEnd: to,
  })

  test.each([
    ["a digit with room", "9", at("2048", 4), false],
    ["a letter", "a", at("2048", 4), true],
    ["a digit in a full field", "9", at("204816", 2), true],
    ["a digit over a selected one", "9", at("204816", 2, 3), false],
    ["a letter over a selected digit", "a", at("204816", 2, 3), true],
    ["a paste", "204 816", at("204816", 6), false],
    ["Enter", "\n", at("204816", 6), false],
    ["Enter in older Firefox", "\r", at("204816", 6), false],
  ])("%s", (_, data, currentTarget, blocked) => {
    let prevented = false
    const preventDefault = () => {
      prevented = true
    }
    codeHandlers(6).onBeforeInput({ data, currentTarget, preventDefault })
    expect(prevented).toBe(blocked)
  })
})

describe("a pasted code", () => {
  test.each([
    ["204816", true],
    ["204 816", true],
    ["Your code is 204 816.", true],
    ["2048", false],
    ["2048169", false],
    ["", false],
  ])("%j selects the old code: %s", (text, replaced) => {
    let selected = false
    const select = () => {
      selected = true
    }
    const clipboardData = { getData: () => text }
    codeHandlers(6).onPaste({ clipboardData, currentTarget: { select } })
    expect(selected).toBe(replaced)
  })
})
