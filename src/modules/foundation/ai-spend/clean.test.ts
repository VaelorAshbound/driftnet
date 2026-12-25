import { describe, expect, test } from "vite-plus/test"
import { newMark, promptWithin, visible } from "./clean.ts"

const at = (code: number) => String.fromCodePoint(code)

describe("what a model gets to read", () => {
  test.each([
    ["zero width space", 0x20_0b],
    ["turned around", 0x20_2e],
    ["soft hyphen", 0xad],
    ["byte order mark", 0xfe_ff],
    ["a tag letter", 0xe_00_41],
  ])("no hidden characters: %s", (_, code) => {
    expect(visible(`pay${at(code)}pal`)).toBe("paypal")
  })

  test.each([0x20_0c, 0x20_0d])("but the two that join letters", (code) => {
    expect(visible(`a${at(code)}b`)).toBe(`a${at(code)}b`)
  })

  test("ours, then what others wrote, marked as such", () => {
    expect(
      promptWithin(100, "m", { question: "Sum up.", material: "Hello" })
    ).toBe("Sum up.\n\n<m>\nHello\n</m>")
  })

  test("others can't end their part: its mark is another each time", () => {
    const marks = new Set(Array.from({ length: 50 }, newMark))
    expect(marks.size).toBe(50)
    for (const mark of marks) expect(mark).toMatch(/^material-[0-9a-f]{8}$/)
  })

  test("their part is cut to what still fits, never in half a character", () => {
    const whole = promptWithin(15, "m", { question: "Q", material: "abcdef" })
    expect(whole).toBe("Q\n\n<m>\nabc\n</m>")
    expect(whole).toHaveLength(15)
    expect(promptWithin(15, "m", { question: "Q", material: "ab😀cd" })).toBe(
      "Q\n\n<m>\nab\n</m>"
    )
  })

  test("ours is never cut: too long is too long", () => {
    expect(promptWithin(3, "m", { question: "abc" })).toBe("abc")
    expect(promptWithin(2, "m", { question: "abc" })).toBeUndefined()
    const both = { question: "Q", material: "a" }
    expect(promptWithin(13, "m", both)).toHaveLength(13)
    expect(promptWithin(12, "m", both)).toBeUndefined()
  })
})
