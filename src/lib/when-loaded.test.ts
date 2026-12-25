import { expect, test } from "vite-plus/test"
import { timeOf, whenLoaded } from "./when-loaded.ts"

test("the time, and the day when that wasn't today", () => {
  const at = new Date(2026, 11, 24, 14, 5).getTime()
  const later = new Date(2026, 11, 24, 23, 0).getTime()
  const next = new Date(2026, 11, 25, 14, 5).getTime()
  expect(whenLoaded(at, later)).toBe("at 14:05")
  expect(whenLoaded(at, next)).toBe("on 24 December at 14:05")
  expect(timeOf(at, later)).toBe("14:05")
  expect(timeOf(at, next)).toBe("24 December at 14:05")
})
