import { describe, expect, test } from "vite-plus/test"
import { lastSlot, nextSlot, type Schedule } from "./schedule.ts"

const at = (text: string) => new Date(text)

describe("when a job was due last, and is next", () => {
  test.each<[string, Schedule, string, string, string]>([
    [
      "hour",
      { every: "hour" },
      "2026-12-24T21:07:00Z",
      "2026-12-24T21:00:00Z",
      "2026-12-24T22:00:00Z",
    ],
    [
      "hour, over new year",
      { every: "hour" },
      "2026-12-31T23:59:59Z",
      "2026-12-31T23:00:00Z",
      "2027-01-01T00:00:00Z",
    ],
    [
      "day, after its hour",
      { every: "day", hour: 3 },
      "2026-12-24T21:07:00Z",
      "2026-12-24T03:00:00Z",
      "2026-12-25T03:00:00Z",
    ],
    [
      "day, before its hour",
      { every: "day", hour: 3 },
      "2027-01-01T02:59:59Z",
      "2026-12-31T03:00:00Z",
      "2027-01-01T03:00:00Z",
    ],
    [
      "day, on the dot",
      { every: "day", hour: 3 },
      "2026-12-24T03:00:00Z",
      "2026-12-24T03:00:00Z",
      "2026-12-25T03:00:00Z",
    ],
    [
      "month, after its day",
      { every: "month", day: 2, hour: 5 },
      "2026-12-24T00:00:00Z",
      "2026-12-02T05:00:00Z",
      "2027-01-02T05:00:00Z",
    ],
    [
      "month, before its day",
      { every: "month", day: 28, hour: 5 },
      "2027-01-10T00:00:00Z",
      "2026-12-28T05:00:00Z",
      "2027-01-28T05:00:00Z",
    ],
  ])("every %s", (_, schedule, now, last, next) => {
    expect(lastSlot(schedule, at(now))).toEqual(at(last))
    expect(nextSlot(schedule, at(now))).toEqual(at(next))
  })
})
