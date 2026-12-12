import { describe, expect, test } from "vite-plus/test"
import { timestampOf, uuidv7 } from "./uuidv7.ts"

const FORMAT =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe("uuidv7 (RFC 9562)", () => {
  test("has the version 7 and variant bits", () => {
    expect(uuidv7()).toMatch(FORMAT)
  })

  test("carries the millisecond timestamp", () => {
    expect(timestampOf(uuidv7(() => 1_765_000_000_123))).toBe(1_765_000_000_123)
  })

  test("sorts by time", () => {
    const earlier = uuidv7(() => 1_000)
    const later = uuidv7(() => 2_000)
    expect(earlier < later).toBe(true)
  })

  test("10,000 ids are unique", () => {
    const ids = new Set(Array.from({ length: 10_000 }, () => uuidv7(() => 5)))
    expect(ids.size).toBe(10_000)
  })
})
