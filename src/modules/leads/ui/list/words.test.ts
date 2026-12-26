import { describe, expect, test } from "vite-plus/test"
import {
  actionsOf,
  ago,
  dayOf,
  doneWord,
  leaves,
  linkOf,
  marked,
  nameOf,
  siteOf,
  sourceIn,
  VIEW_OF,
  viewIn,
} from "./words.ts"

const NOW = Date.UTC(2026, 5, 15, 12)
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const before = (ms: number) => new Date(NOW - ms)

describe("what the address may say", () => {
  test("a view by its name; New isn't in it, and anything else is New", () => {
    expect(viewIn("in-contact")).toBe("in-contact")
    for (const other of ["new", "nope", "", 3, null, undefined, ["saved"]])
      expect(viewIn(other)).toBeUndefined()
  })

  test("a source by its id, and nothing that our server would refuse", () => {
    expect(sourceIn("sources-places.map")).toBe("sources-places.map")
    const long = `a.${"b".repeat(99)}`
    for (const other of ["map", "A.b", "a.b c", long, 3, undefined, ["a.b"]])
      expect(sourceIn(other)).toBeUndefined()
    expect(sourceIn(long.slice(0, 100))).toBe(long.slice(0, 100))
  })
})

test("what can be decided, and what it is called then", () => {
  expect(actionsOf({ status: "new" })).toEqual(["saved", "dismissed"])
  expect(actionsOf({ status: "saved" })).toEqual(["dismissed"])
  expect(actionsOf({ status: "dismissed" })).toEqual(["new"])
  expect(actionsOf({ status: "talking" })).toEqual([])
  expect((["saved", "dismissed", "new"] as const).map(doneWord)).toEqual([
    "Saved",
    "Dismissed",
    "Back in New",
  ])
  expect([VIEW_OF.talking, VIEW_OF.won, VIEW_OF.lost]).toEqual([
    "in-contact",
    "closed",
    "closed",
  ])
})

test("each view has its name", () => {
  expect(nameOf("in-contact")).toBe("In contact")
})

test.each([
  [0, "just now"],
  // Its clock may be ahead of this one.
  [-5 * MINUTE, "just now"],
  [MINUTE - 1, "just now"],
  [MINUTE, "1 min ago"],
  [HOUR - 1, "59 min ago"],
  [HOUR, "1 h ago"],
  [DAY - 1, "23 h ago"],
  [DAY, "1 day ago"],
  [2 * DAY, "2 days ago"],
  [14 * DAY - 1, "13 days ago"],
  [14 * DAY, "1 June"],
])("%i ms before now is “%s”", (ms, words) => {
  expect(ago(before(ms), NOW)).toBe(words)
})

test.each([
  [5 * DAY, "Leaves in 5 days"],
  [4 * DAY + 1, "Leaves in 5 days"],
  [DAY, "Leaves in 1 day"],
  [1, "Leaves in 1 day"],
  [0, "Leaves today"],
  [-DAY, "Leaves today"],
])("%i ms from now: “%s”", (ms, words) => {
  expect(leaves(new Date(NOW + ms), NOW)).toBe(words)
})

test("a website is read without https:// and a lone slash", () => {
  const site = (website: string | null) => siteOf({ website })
  expect(site("https://larkhaven-bakery.example/")).toBe(
    "larkhaven-bakery.example"
  )
  expect(site("http://social.example/@lark")).toBe("social.example/@lark")
  expect(site(null)).toBeNull()
})

test("only a link that a browser may open is one", () => {
  expect(linkOf({ website: "https://a.example/" })).toBe("https://a.example/")
  for (const website of ["javascript:alert(1)", "data:text/html,x", null])
    expect(linkOf({ website })).toBeUndefined()
})

test("the words that were looked for are found, whatever their case", () => {
  expect(marked("Larkhaven Bakery", "HAVEN")).toEqual([
    "Lark",
    "haven",
    " Bakery",
  ])
  expect(marked("Larkhaven", "nope")).toEqual(["Larkhaven", "", ""])
  expect(marked("Larkhaven", "")).toEqual(["Larkhaven", "", ""])
  expect(marked("İİ Lark", "lark")).toEqual(["İİ Lark", "", ""])
})

test("a day of another year says which", () => {
  expect(dayOf(before(299 * DAY), NOW)).toBe("20 August")
  expect(dayOf(before(300 * DAY), NOW)).toBe("19 August 2025")
})
