import { describe, expect, test } from "vite-plus/test"
import type { LeadStatus } from "../schema.ts"
import { type Contact, contactAfter, moduleMove } from "./moves.ts"

const M = "moves"
const _ = "stays"
const D = "dismissed"

describe("a module only moves a lead forward", () => {
  const to = ["contacted", "talking", "won", "lost"] as const
  test.each([
    ["new", [M, M, M, M]],
    ["saved", [M, M, M, M]],
    ["contacted", [_, M, M, M]],
    ["talking", [_, _, M, M]],
    ["won", [_, _, _, _]],
    ["lost", [_, M, _, _]],
    ["dismissed", [D, D, D, D]],
  ] as const)("%s", (from, expected) => {
    expect(to.map((status) => moduleMove(from, status))).toEqual(expected)
  })
})

describe("contacted", () => {
  const FIRST = new Date("2026-11-01")
  const NOW = new Date("2026-12-01")
  const never: Contact = { contactedAt: null, contactedBy: null }
  const byOwner: Contact = { contactedAt: FIRST, contactedBy: "owner" }
  const byModule: Contact = { contactedAt: FIRST, contactedBy: "outreach" }
  const FURTHER: LeadStatus[] = ["contacted", "talking", "won", "lost"]
  const BACK: LeadStatus[] = ["new", "saved"]

  test.each(FURTHER)("the first move to %s sets it", (to) => {
    for (const by of ["owner", "inbox"] as const)
      expect(contactAfter(never, { to, by, at: NOW })).toEqual({
        contactedAt: NOW,
        contactedBy: by,
      })
  })

  test.each(FURTHER)("a second one, to %s, keeps the day", (to) => {
    expect(contactAfter(byOwner, { to, by: "owner", at: NOW })).toEqual(byOwner)
    expect(contactAfter(byModule, { to, by: "owner", at: NOW })).toEqual(
      byModule
    )
    expect(contactAfter(byModule, { to, by: "inbox", at: NOW })).toEqual(
      byModule
    )
  })

  test.each(FURTHER)("a module's move to %s makes the owner's stay", (to) => {
    expect(contactAfter(byOwner, { to, by: "inbox", at: NOW })).toEqual({
      contactedAt: FIRST,
      contactedBy: "inbox",
    })
  })

  test.each(BACK)("the owner goes back to %s: a wrong tap is undone", (to) => {
    const move = { to, by: "owner", at: NOW } as const
    expect(contactAfter(byOwner, move)).toEqual(never)
    expect(contactAfter(byModule, move)).toEqual(byModule)
    expect(contactAfter(never, move)).toEqual(never)
  })

  test("dismissing changes nothing about it", () => {
    const move = { to: "dismissed", by: "owner", at: NOW } as const
    for (const before of [never, byOwner, byModule])
      expect(contactAfter(before, move)).toEqual(before)
  })
})
