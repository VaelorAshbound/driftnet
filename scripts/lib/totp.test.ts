import { describe, expect, test } from "vite-plus/test"
import { base32, isRightCode, setupUri, totp } from "./totp.ts"

// RFC 6238, appendix B: the SHA-1 rows, cut to their last six digits.
const RFC_SECRET = "12345678901234567890"

describe("totp", () => {
  test.each([
    [59, "287082"],
    [1_111_111_109, "081804"],
    [1_111_111_111, "050471"],
    [1_234_567_890, "005924"],
    [2_000_000_000, "279037"],
    [20_000_000_000, "353130"],
  ])("at second %i the RFC's code is %s", (second, code) => {
    expect(totp(RFC_SECRET, second * 1000)).toBe(code)
  })
})

describe("isRightCode", () => {
  const at = 1_111_111_111_000
  const off = (periods: number) => totp(RFC_SECRET, at + periods * 30_000)

  test.each([-1, 0, 1])("takes the code %i periods away", (periods) => {
    expect(isRightCode(RFC_SECRET, off(periods), at)).toBe(true)
  })

  test("takes it as apps show it, in two groups", () => {
    const code = off(0)
    expect(
      isRightCode(RFC_SECRET, `${code.slice(0, 3)} ${code.slice(3)} `, at)
    ).toBe(true)
  })

  test.each([off(-2), off(2), "", "12345", "abcdef"])("refuses %j", (code) => {
    expect(isRightCode(RFC_SECRET, code, at)).toBe(false)
  })
})

// RFC 4648, section 10, without the padding.
test.each([
  ["", ""],
  ["f", "MY"],
  ["fo", "MZXQ"],
  ["foo", "MZXW6"],
  ["foob", "MZXW6YQ"],
  ["fooba", "MZXW6YTB"],
  ["foobar", "MZXW6YTBOI"],
])("base32 of %j is %j", (text, encoded) => {
  expect(base32(text)).toBe(encoded)
})

test("the setup address says whose code it is, and how to make it", () => {
  const uri = new URL(setupUri("foobar", "owner@example.com"))
  expect(uri.href).toMatch(/^otpauth:\/\/totp\/Driftnet:owner%40example\.com\?/)
  expect(Object.fromEntries(uri.searchParams)).toEqual({
    secret: "MZXW6YTBOI",
    issuer: "Driftnet",
    digits: "6",
    period: "30",
  })
})
