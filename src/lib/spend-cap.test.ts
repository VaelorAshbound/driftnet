import { expect, test } from "vite-plus/test"
import { capLevel, nextStart } from "./spend-cap.ts"

test.each([
  [0, 0, "off"],
  [500, 0, "off"],
  [0, 6000, "calm"],
  [4799, 6000, "calm"],
  [4800, 6000, "near"],
  [5999, 6000, "near"],
  [6000, 6000, "reached"],
  [7000, 6000, "reached"],
] as const)("%d spent of %d cents: %s", (spent, cap, level) => {
  expect(capLevel(spent, cap)).toBe(level)
})

test("when the next month starts", () => {
  expect(nextStart("2026-11")).toBe("1 December")
  expect(nextStart("2026-12")).toBe("1 January")
})
