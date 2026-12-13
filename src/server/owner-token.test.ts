import { describe, expect, test } from "vite-plus/test"
import { OWNER_TOKEN_MIN_LENGTH, ownerTokenDenied } from "./owner-token"

const SECRET = "s".repeat(OWNER_TOKEN_MIN_LENGTH)

describe("ownerTokenDenied", () => {
  test("opens for the exact secret", () => {
    expect(ownerTokenDenied(SECRET, SECRET)).toBeNull()
  })

  test.each([
    ["no secret configured", undefined, SECRET, "no-secret"],
    ["an empty secret", "", "", "no-secret"],
    [
      "a secret under the minimum",
      "s".repeat(31),
      "s".repeat(31),
      "weak-secret",
    ],
    ["no token sent", SECRET, undefined, "mismatch"],
    ["a wrong length", SECRET, `${SECRET}s`, "mismatch"],
    ["the last character differs", SECRET, `${"s".repeat(31)}t`, "mismatch"],
    ["the first character differs", SECRET, `t${"s".repeat(31)}`, "mismatch"],
  ])("refuses %s", (_, secret, given, reason) => {
    expect(ownerTokenDenied(secret, given)).toBe(reason)
  })
})
