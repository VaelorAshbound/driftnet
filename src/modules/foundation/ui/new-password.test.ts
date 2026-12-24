import { expect, test } from "vite-plus/test"
import { newPasswordProblem } from "./new-password.ts"

test.each([
  ["", "Enter a new password."],
  ["eleven char", "Use at least 12 characters."],
  ["twelve chars", undefined],
  ["x".repeat(128), undefined],
  ["x".repeat(129), "Use at most 128 characters."],
])("%j", (typed, problem) => {
  expect(newPasswordProblem(typed)).toBe(problem)
})
