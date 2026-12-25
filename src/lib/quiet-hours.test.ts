import { describe, expect, test } from "vite-plus/test"
import { quietUntil } from "./quiet-hours.ts"

const night = { start: "22:00", end: "07:00" }
const noon = { start: "12:00", end: "13:30" }
const at = (time: string) => new Date(time)

describe("quietUntil", () => {
  test.each([
    ["the first minute", "2026-12-24T22:00:00Z", "2026-12-25T07:00:00.000Z"],
    ["past midnight", "2026-12-25T03:12:45Z", "2026-12-25T07:00:00.000Z"],
    ["the last second", "2026-12-25T06:59:59Z", "2026-12-25T07:00:00.000Z"],
    ["just before", "2026-12-24T21:59:59Z", undefined],
    ["the minute it ends", "2026-12-25T07:00:00Z", undefined],
  ])("over midnight: %s", (_, now, until) => {
    expect(quietUntil(night, "UTC", at(now))?.toISOString()).toBe(until)
  })

  test("within a day", () => {
    const until = (now: string) =>
      quietUntil(noon, "UTC", at(now))?.toISOString()
    expect(until("2026-12-24T12:29:00Z")).toBe("2026-12-24T13:30:00.000Z")
    expect(until("2026-12-24T11:59:00Z")).toBeUndefined()
    expect(until("2026-12-24T23:00:00Z")).toBeUndefined()
  })

  test("by the clock of the time zone", () => {
    const until = quietUntil(night, "Asia/Tokyo", at("2026-12-24T14:00:00Z"))
    expect(until?.toISOString()).toBe("2026-12-24T22:00:00.000Z")
  })

  test("a night an hour shorter or longer ends when the clock says so", () => {
    const until = (now: string) =>
      quietUntil(night, "Europe/Berlin", at(now))?.toISOString()
    expect(until("2026-03-28T22:00:00Z")).toBe("2026-03-29T05:00:00.000Z")
    expect(until("2026-10-24T21:00:00Z")).toBe("2026-10-25T06:00:00.000Z")
  })

  test("an end that the clock skips: right after it", () => {
    const quiet = { start: "22:00", end: "02:30" }
    const now = at("2026-03-28T23:00:00Z")
    expect(quietUntil(quiet, "Europe/Berlin", now)?.toISOString()).toBe(
      "2026-03-29T01:00:00.000Z"
    )
  })
})
