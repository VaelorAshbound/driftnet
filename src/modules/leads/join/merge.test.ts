import { describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import type { LeadId, LeadStatus } from "../contract.ts"
import {
  type Family,
  firstContact,
  type Join,
  merge,
  type Shared,
  takeOut,
} from "./merge.ts"

const day = (n: number) => new Date(Date.UTC(2026, 5, n))
const EMPTY: Shared = {
  status: "new",
  contactedAt: null,
  contactedBy: null,
  website: null,
  hasNoWebsite: false,
  category: null,
  country: null,
}
const lead = (more: Partial<Shared> = {}): Shared => ({ ...EMPTY, ...more })
const NO_CONTACT = { contactedAt: null, contactedBy: null }

describe("joined", () => {
  const ORDER: LeadStatus[] = [
    "won",
    "talking",
    "lost",
    "contacted",
    "saved",
    "new",
    "dismissed",
  ]
  test("the further status counts, dismissed only when both are", () => {
    for (const [i, a] of ORDER.entries())
      for (const [j, b] of ORDER.entries())
        expect(merge(lead({ status: a }), lead({ status: b })).status).toBe(
          ORDER[Math.min(i, j)]
        )
  })

  test("the earlier contact counts, and is sure when a module set one", () => {
    const owner = { contactedAt: day(1), contactedBy: "owner" } as const
    const module = { contactedAt: day(2), contactedBy: "outreach" } as const
    const sure = { contactedAt: day(1), contactedBy: "outreach" }
    expect(merge(lead(owner), lead(module))).toMatchObject(sure)
    expect(merge(lead(module), lead(owner))).toMatchObject(sure)
    expect(merge(lead(), lead(owner))).toMatchObject(owner)
    expect(merge(lead(module), lead())).toMatchObject(module)
    expect(firstContact()).toEqual(NO_CONTACT)
  })

  test("what the one that stays doesn't have it gets", () => {
    const a = { website: "https://a.example/", category: "a", country: "DE" }
    const b = { website: "https://b.example/", category: "b", country: "FR" }
    expect(merge(lead(), lead(b))).toEqual(lead(b))
    expect(merge(lead(a), lead(b))).toEqual(lead(a))
  })

  test("no website for one that the owner took it from", () => {
    const other = lead({ website: "https://b.example/" })
    expect(merge(lead({ hasNoWebsite: true }), other)).toEqual(
      lead({ hasNoWebsite: true })
    )
    expect(merge(other, lead({ hasNoWebsite: true }))).toEqual(other)
  })
})

/** Joins as the database does it: a joined one keeps its row as it was. */
function joinInto(family: Family, intoId: LeadId, leadId: LeadId): Family {
  const [stays, joined] = [family.leads.get(intoId), family.leads.get(leadId)]
  if (!stays || !joined) throw new Error("no such lead")
  const join: Join = { leadId, intoId, before: stays, since: NO_CONTACT }
  return {
    joins: [...family.joins, join],
    leads: new Map(family.leads).set(intoId, merge(stays, joined)),
  }
}
const familyOf = (...all: Shared[]) => {
  const ids = all.map(() => newId<"Lead">())
  const leads = new Map(all.map((one, i) => [ids[i] as LeadId, one] as const))
  return { ids, family: { joins: [], leads } satisfies Family }
}
const change = (family: Family, id: LeadId, more: Partial<Shared>): Family => ({
  ...family,
  leads: new Map(family.leads).set(id, {
    ...(family.leads.get(id) ?? EMPTY),
    ...more,
  }),
})

describe("taken apart", () => {
  /** The same numbers each time. */
  function dice(seed: number) {
    let state = seed
    return (sides: number) => {
      state = (state * 48_271) % 2_147_483_647
      return state % sides
    }
  }
  const STATUSES = [
    "new",
    "saved",
    "contacted",
    "talking",
    "won",
    "lost",
    "dismissed",
  ] as const
  function made(roll: (sides: number) => number): Shared {
    const status = STATUSES[roll(7)] ?? "new"
    const isContacted = ["contacted", "talking", "won", "lost"].includes(status)
    const website = roll(2) ? `https://${roll(4)}.example/` : null
    return {
      status,
      ...(isContacted || roll(3) === 0
        ? {
            contactedAt: day(1 + roll(9)),
            contactedBy: roll(2) ? ("owner" as const) : ("outreach" as const),
          }
        : NO_CONTACT),
      website,
      hasNoWebsite: website === null && roll(2) === 1,
      category: roll(2) ? `c${roll(3)}` : null,
      country: roll(2) ? "DE" : null,
    }
  }

  test("any joins, taken apart in any order: each is as it was", () => {
    for (let seed = 1; seed <= 400; seed += 1) {
      const roll = dice(seed)
      const { ids, family } = familyOf(
        ...Array.from({ length: 5 }, () => made(roll))
      )
      let now: Family = family
      const free = [...ids]
      const joined: LeadId[] = []
      while (free.length > 1) {
        const [one] = free.splice(roll(free.length), 1)
        const into = free[roll(free.length)]
        if (!one || !into) throw new Error("none left")
        now = joinInto(now, into, one)
        joined.push(one)
      }
      while (joined.length > 0) {
        const [one] = joined.splice(roll(joined.length), 1)
        if (one) now = takeOut(now, one)
      }
      expect({ seed, ...now }).toEqual({ seed, ...family })
    }
  })

  test("what changed since stays with the one that stayed", () => {
    const { ids, family } = familyOf(
      lead(),
      lead({ status: "saved", website: "https://b.example/", country: "DE" })
    )
    const [a, b] = ids as [LeadId, LeadId]
    const since = {
      status: "lost",
      website: "https://new.example/",
      category: "bakery",
      country: "FR",
      contactedAt: day(5),
      contactedBy: "owner",
    } as const
    const { leads } = takeOut(change(joinInto(family, a, b), a, since), b)
    expect(leads.get(a)).toEqual(lead(since))
    // Whoever the message went to, it may have been this one.
    expect(leads.get(b)).toEqual({
      ...family.leads.get(b),
      contactedAt: day(5),
      contactedBy: "owner",
    })
  })

  test("contacted before by one only: the other wasn't", () => {
    const contacted = {
      status: "contacted",
      contactedAt: day(1),
      contactedBy: "outreach",
    } as const
    const { ids, family } = familyOf(lead(), lead(contacted))
    const [a, b] = ids as [LeadId, LeadId]
    const { leads } = takeOut(joinInto(family, a, b), b)
    expect([leads.get(a), leads.get(b)]).toEqual([lead(), lead(contacted)])
  })

  test("a module's message in between counts for all it can have reached", () => {
    const contacted = {
      status: "contacted",
      contactedAt: day(1),
      contactedBy: "outreach",
    } as const
    const { ids, family } = familyOf(lead(), lead(), lead(contacted))
    const [a, b, c] = ids as [LeadId, LeadId, LeadId]
    const all = joinInto(joinInto(family, b, c), a, b)
    const since = { contactedAt: day(7), contactedBy: "inbox" } as const
    const { leads } = takeOut(
      { ...all, joins: all.joins.map((join) => ({ ...join, since })) },
      c
    )
    expect(leads.get(a)).toEqual(lead(since))
    expect(leads.get(b)).toEqual(lead(since))
    expect(leads.get(c)).toEqual(lead(contacted))
  })

  test("moved on since: it keeps the day, though the other one had it", () => {
    const { ids, family } = familyOf(
      lead(),
      lead({
        status: "contacted",
        contactedAt: day(1),
        contactedBy: "owner",
      })
    )
    const [a, b] = ids as [LeadId, LeadId]
    const { leads } = takeOut(
      change(joinInto(family, a, b), a, { status: "talking" }),
      b
    )
    expect(leads.get(a)).toEqual(
      lead({ status: "talking", contactedAt: day(1), contactedBy: "owner" })
    )
  })

  test("moved on by the owner: a day of the other's message isn't sure", () => {
    const contacted = {
      status: "contacted",
      contactedAt: day(1),
      contactedBy: "outreach",
    } as const
    const { ids, family } = familyOf(lead(), lead(contacted))
    const [a, b] = ids as [LeadId, LeadId]
    const joined = change(joinInto(family, a, b), a, { status: "talking" })
    // Nobody wrote to it: the owner can take it back.
    expect(takeOut(joined, b).leads.get(a)).toEqual(
      lead({ status: "talking", contactedAt: day(1), contactedBy: "owner" })
    )
    // But a message sent in between went to it too, and has a day of its own.
    const since = { contactedAt: day(8), contactedBy: "inbox" } as const
    const written = {
      ...joined,
      joins: joined.joins.map((join) => ({ ...join, since })),
    }
    expect(takeOut(written, b).leads.get(a)).toEqual(
      lead({ status: "talking", ...since })
    )
  })

  test("a message in between isn't forgotten when the last one goes", () => {
    const contacted = (n: number) =>
      lead({
        status: "contacted",
        contactedAt: day(n),
        contactedBy: "outreach",
      })
    const { ids, family } = familyOf(lead(), contacted(1), contacted(3))
    const [a, b, c] = ids as [LeadId, LeadId, LeadId]
    const since = { contactedAt: day(8), contactedBy: "inbox" } as const
    const one = joinInto(family, a, b)
    // After the message, the third one was joined into it too.
    const written = {
      ...one,
      joins: one.joins.map((join) => ({ ...join, since })),
    }
    const all = joinInto(written, a, c)
    for (const order of [
      [b, c],
      [c, b],
    ]) {
      let now = all
      for (const id of order) now = takeOut(now, id)
      expect(now.leads.get(a)).toEqual(lead(since))
    }
  })

  test("what was found for one after another was joined goes with it", () => {
    const found = {
      website: "https://b.example/",
      category: "cafe",
      country: "FR",
    }
    const { ids, family } = familyOf(lead(), lead(), lead())
    const [a, b, c] = ids as [LeadId, LeadId, LeadId]
    const both = joinInto(joinInto(family, a, b), a, c)
    // A source writes on its own row, and on the one that stayed.
    const now = takeOut(change(change(both, b, found), a, found), b)
    expect(now.leads.get(a)).toEqual(lead())
    expect(now.leads.get(b)).toEqual(lead(found))
    expect(takeOut(now, c).leads.get(a)).toEqual(lead())
  })

  test("one that isn't joined, or whose row is missing, is a bug", () => {
    const { ids, family } = familyOf(lead(), lead())
    const [a, b] = ids as [LeadId, LeadId]
    expect(() => takeOut(family, b)).toThrow("not joined")
    const joined = joinInto(family, a, b)
    expect(() => takeOut({ ...joined, leads: new Map() }, b)).toThrow(
      "without its row"
    )
  })
})
