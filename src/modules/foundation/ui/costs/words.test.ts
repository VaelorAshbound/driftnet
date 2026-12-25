import { describe, expect, test } from "vite-plus/test"
import { cap, each, forecast, money, monthName, taskName } from "./words"

test("money, and a cap without its empty cents", () => {
  expect([money(2340), money(5), money(123_456)]).toEqual([
    "$23.40",
    "$0.05",
    "$1,234.56",
  ])
  expect([cap(6000), cap(6050), cap(100_000)]).toEqual([
    "$60",
    "$60.50",
    "$1,000",
  ])
})

test("a month by its name", () => {
  expect(monthName("2026-11")).toBe("November 2026")
})

test("a task by its name", () => {
  expect(taskName("outreach.draft-first-email")).toBe(
    "Outreach: draft first email"
  )
})

test("what one call cost, also when that is less than a cent", () => {
  expect([each(576, 64), each(3, 10), each(10, 10), each(5, 0)]).toEqual([
    "$0.09",
    "<$0.01",
    "$0.01",
    "–",
  ])
})

describe("where the month ends", () => {
  const at = (day: string, spentCents: number, capCents = 6000) =>
    forecast({
      month: "2026-12",
      asOf: new Date(`2026-12-${day}T00:00:00Z`),
      spentCents,
      capCents,
    })

  test("under the cap", () => {
    expect(at("16", 2340)).toBe(
      "At this pace: about $48 by 31 December, under the $60 cap."
    )
    expect(at("16", 10)).toBe(
      "At this pace: less than $1 by 31 December, under the $60 cap."
    )
  })

  test("never says more than the cap and that it is under it", () => {
    expect(at("16", 2925, 6050)).toBe(
      "At this pace: about $60 by 31 December, under the $60.50 cap."
    )
  })

  test("over it: the day", () => {
    expect(at("11", 3000)).toBe(
      "At this pace the cap is reached around 21 December. AI would pause then."
    )
  })

  test("not in the first days, of nothing, or of a cap that is reached", () => {
    expect(at("03", 1000)).toBeNull()
    expect(at("16", 0)).toBeNull()
    expect(at("16", 6000)).toBeNull()
  })
})
