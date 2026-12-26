import { describe, expect, test } from "vite-plus/test"
import type { LeadPage, ShownSighting } from "../../contract"
import { whatWeKnow } from "./what-we-know"

const NOW = Date.parse("2026-12-26T12:00:00Z")
const HOUR = 3_600_000

const seen = (
  sourceName: string,
  facts: ShownSighting["facts"],
  more: Partial<ShownSighting> = {}
) => ({ sourceName, facts, ...more }) as ShownSighting
const lead = (more: Partial<LeadPage>, ...items: ShownSighting[]) =>
  ({
    kind: "business",
    category: null,
    country: null,
    lastSeenAt: new Date(NOW - 3 * HOUR),
    ...more,
    sightings: { items, nextCursor: null },
  }) as LeadPage
const post = seen("Hacker News", { type: "post" })
const map = seen("The map", { type: "place", city: "Larkhaven" })
const byHand = seen("Added by hand", { type: "by-hand" })

describe("what we know, in a sentence", () => {
  test("what they are, where, and every source once", () => {
    const known = lead({ category: "ceramics_studio" }, post, post, map)
    expect(whatWeKnow(known, NOW)).toBe(
      "A ceramics studio in Larkhaven, seen on Hacker News and on the map, last 3 h ago."
    )
  })

  test("three sources read as a list", () => {
    const board = seen("The board", { type: "job" })
    expect(whatWeKnow(lead({}, post, map, board), NOW)).toContain(
      "seen on Hacker News, on the map and on the board, last"
    )
  })

  test.each([
    [{ category: "art-gallery" }, "An art gallery, seen"],
    [{ category: null }, "A business, seen"],
    [{ kind: "person" as const }, "A person, seen"],
    [{ country: "CA" }, "A business in Canada, seen"],
    [{ country: "US" }, "A business in the United States, seen"],
    [{ country: "??" }, "A business, seen"],
  ])("%o: %s", (more, start) => {
    expect(whatWeKnow(lead(more, post), NOW).startsWith(start)).toBe(true)
  })

  test("the city says more than the country", () => {
    expect(whatWeKnow(lead({ country: "CA" }, map), NOW)).toContain(
      "in Larkhaven, seen"
    )
  })

  test.each([
    [0, "seen on Hacker News just now."],
    [30 * 24 * HOUR, "seen on Hacker News, last on 26 November."],
  ])("%i ms ago: %s", (ms, end) => {
    const known = lead({ lastSeenAt: new Date(NOW - ms) }, post)
    expect(whatWeKnow(known, NOW).endsWith(end)).toBe(true)
  })

  test("only added by hand", () => {
    expect(whatWeKnow(lead({}, byHand), NOW)).toBe(
      "You added this one by hand. Nothing else is known yet."
    )
  })

  test("added by hand, and we know more than that", () => {
    expect(whatWeKnow(lead({ country: "CA" }, byHand), NOW)).toBe(
      "A business in Canada, added by you 3 h ago."
    )
    // Their own addition is no place where they were seen.
    expect(whatWeKnow(lead({}, byHand, post), NOW)).toBe(
      "A business, seen on Hacker News, last 3 h ago."
    )
  })
})
