import { describe, expect, test } from "vite-plus/test"
import { LegalIdentity, SettingsSections } from "../../contract.ts"
import { hoursOf, isFull, problems } from "./checks.ts"
import { type Draft, draftOf, newOffer, valueOf } from "./draft.ts"
import { SECTIONS, type SectionId, sectionOf } from "./sections.ts"
import { differences, summary } from "./words.ts"

// DN-22: what is typed, what is stored of it, and what is wrong with it.

const offer = {
  ...newOffer(),
  name: "Speed fix",
  from: "600",
  to: "$1,200.50",
  fromDays: "2",
  toDays: "4",
}
const GOOD: Record<SectionId, Draft> = {
  identity: {
    fields: {
      publicName: " Vaelor Ashbound ",
      brand: "RuntimeDrift",
      portfolioUrl: "https://runtimedrift.dev",
      teamUrl: "",
      signature: "Vaelor Ashbound\r\nRuntimeDrift\t· runtimedrift.dev\n",
    },
    offers: [],
  },
  legal: { fields: { legalName: "Jordan Sample" }, offers: [] },
  company: {
    fields: {
      registeredName: "Example Studio Ltd",
      street: "12 Harbour Row",
      town: "Larkhaven",
      postcode: "",
      country: "Freeland",
      teamLine: "",
      isPastClient: "yes",
    },
    offers: [],
  },
  offers: { fields: {}, offers: [offer] },
  goals: {
    fields: { first: "3,000", second: "$10000", third: "" },
    offers: [],
  },
  schedule: {
    fields: {
      timeZone: "Europe/Berlin",
      quietStart: "22:00",
      quietEnd: "07:00",
      sendStart: "09:00",
      sendEnd: "17:00",
    },
    offers: [],
  },
}
const IDS = SECTIONS.map(({ id }) => id)
const serverTakes = (id: SectionId, draft: Draft) => {
  const schema = id === "legal" ? LegalIdentity : SettingsSections[id]
  return schema.safeParse(valueOf(id, draft)).success
}
const withField = (id: SectionId, fields: Record<string, string>): Draft => ({
  ...GOOD[id],
  fields: { ...GOOD[id].fields, ...fields },
})
const withOffer = (change: Partial<typeof offer>): Draft => ({
  fields: {},
  offers: [{ ...offer, ...change }],
})

describe.each(IDS)("%s", (id) => {
  test("is stored, and shown again as it is stored", () => {
    expect(problems(id, GOOD[id])).toEqual({})
    const value = valueOf(id, GOOD[id])
    const schema = id === "legal" ? LegalIdentity : SettingsSections[id]
    expect(schema.parse(value)).toEqual(value)
    expect(valueOf(id, draftOf(id, value))).toEqual(value)
    expect(problems(id, draftOf(id, value))).toEqual({})
  })
})

test("money, days and marks are cleaned up", () => {
  expect(valueOf("goals", GOOD.goals)).toEqual({
    monthlyTargetsCents: [300_000, 1_000_000],
  })
  expect(draftOf("offers", valueOf("offers", GOOD.offers)).offers).toEqual([
    { ...offer, to: "1,200.50" },
  ])
  expect(valueOf("identity", GOOD.identity)).toMatchObject({
    publicName: "Vaelor Ashbound",
    signature: "Vaelor Ashbound\nRuntimeDrift · runtimedrift.dev",
  })
})

test("before the first save the fields are empty, and most are needed", () => {
  const missing = (id: SectionId) =>
    Object.keys(problems(id, draftOf(id, null)))
  expect(missing("identity")).toEqual(["fields.publicName", "fields.brand"])
  expect(missing("legal")).toEqual(["fields.legalName"])
  expect(missing("company")).toHaveLength(4)
  expect(missing("offers")).toEqual([])
  expect(missing("goals")).toEqual(["fields.first"])
  expect(missing("schedule")).toHaveLength(5)
})

// What the page refuses the server refuses, and the other way round.
test.each<[string, SectionId, Draft, string]>([
  [
    "a name too long",
    "identity",
    withField("identity", { brand: "x".repeat(81) }),
    "fields.brand",
  ],
  [
    "an address without https",
    "identity",
    withField("identity", { portfolioUrl: "runtimedrift" }),
    "fields.portfolioUrl",
  ],
  [
    "another kind of address",
    "identity",
    withField("identity", { teamUrl: "ftp://runtimedrift.dev" }),
    "fields.teamUrl",
  ],
  [
    "an address that is none",
    "identity",
    withField("identity", { teamUrl: "https://a b" }),
    "fields.teamUrl",
  ],
  [
    "four lines",
    "identity",
    withField("identity", { signature: "a\nb\nc\nd" }),
    "fields.signature",
  ],
  [
    "121 characters",
    "identity",
    withField("identity", { signature: "x".repeat(121) }),
    "fields.signature",
  ],
  [
    "a postcode too long",
    "company",
    withField("company", { postcode: "1".repeat(21) }),
    "fields.postcode",
  ],
  [
    "a goal in words",
    "goals",
    withField("goals", { second: "a lot" }),
    "fields.second",
  ],
  [
    "a goal of nothing",
    "goals",
    withField("goals", { first: "0" }),
    "fields.first",
  ],
  [
    "a goal beyond a million",
    "goals",
    withField("goals", { third: "1,000,001" }),
    "fields.third",
  ],
  [
    "a zone that isn't one",
    "schedule",
    withField("schedule", { timeZone: "Berlin" }),
    "fields.timeZone",
  ],
  [
    "no quiet time",
    "schedule",
    withField("schedule", { quietEnd: "22:00" }),
    "fields.quietEnd",
  ],
  [
    "sending backwards",
    "schedule",
    withField("schedule", { sendEnd: "08:00" }),
    "fields.sendEnd",
  ],
  ["no name", "offers", withOffer({ name: " " }), "offers[0].name"],
  [
    "a name too long",
    "offers",
    withOffer({ name: "x".repeat(81) }),
    "offers[0].name",
  ],
  ["no price", "offers", withOffer({ to: "" }), "offers[0].to"],
  [
    "a price in half cents",
    "offers",
    withOffer({ from: "1.005" }),
    "offers[0].from",
  ],
  [
    "from more than to",
    "offers",
    withOffer({ from: "2,000" }),
    "offers[0].from",
  ],
  ["no days", "offers", withOffer({ fromDays: "0" }), "offers[0].fromDays"],
  [
    "more days than a year",
    "offers",
    withOffer({ toDays: "366" }),
    "offers[0].toDays",
  ],
  [
    "days backwards",
    "offers",
    withOffer({ fromDays: "5" }),
    "offers[0].fromDays",
  ],
])("refused: %s (%s)", (_, id, draft, field) => {
  expect(Object.keys(problems(id, draft))).toEqual([field])
  expect(serverTakes(id, draft)).toBe(false)
})

test.each<[string, SectionId, Draft]>([
  ["a free offer", "offers", withOffer({ from: "0", to: "0" })],
  ["no offers at all", "offers", { fields: {}, offers: [] }],
  [
    "a removed offer, whatever is in it",
    "offers",
    withOffer({ name: "", isRemoved: true }),
  ],
  ["no signature", "identity", withField("identity", { signature: "" })],
  [
    "an address in capitals",
    "identity",
    withField("identity", { teamUrl: "HTTPS://RUNTIMEDRIFT.DEV" }),
  ],
])("taken: %s", (_, id, draft) => {
  expect(problems(id, draft)).toEqual({})
  expect(serverTakes(id, draft)).toBe(true)
})

test("a goal comes after the one before it", () => {
  const fields = { first: "3,000", second: " ", third: "10,000" }
  expect(problems("goals", { fields, offers: [] })).toEqual({
    "fields.second": "Enter this one before the third.",
  })
})

test("nothing to see is nothing typed, and half a character isn't kept", () => {
  const hidden = { fields: { legalName: "\u200B \u2060" }, offers: [] }
  expect(problems("legal", hidden)).toEqual({
    "fields.legalName": "Enter your legal name.",
  })
  expect(serverTakes("legal", hidden)).toBe(false)
  const half = { fields: { legalName: "Jordan \uD83D" }, offers: [] }
  expect(valueOf("legal", half)).toEqual({ legalName: "Jordan \uFFFD" })
})

test("the message says how long a signature is now", () => {
  const { "fields.signature": text } = problems(
    "identity",
    withField("identity", { signature: "x".repeat(130) })
  )
  expect(text).toBe(
    "Keep it to 3 lines and 120 characters (now 1 line, 130 characters)."
  )
})

test("as many offers as the server takes, removed ones not counted", () => {
  const many = (length: number) => Array.from({ length }, () => offer)
  const of = (offers: Draft["offers"]) => ({ fields: {}, offers })
  expect(isFull(of(many(29)))).toBe(false)
  expect(isFull(of([...many(29), { ...offer, isRemoved: true }]))).toBe(false)
  expect(isFull(of(many(30)))).toBe(true)
  expect(serverTakes("offers", of(many(30)))).toBe(true)
  expect(serverTakes("offers", of(many(31)))).toBe(false)
})

test.each([
  [{}, "Quiet 22:00 to 07:00, overnight. Sending 09:00 to 17:00.", false],
  [
    { sendEnd: "22:30" },
    "Quiet 22:00 to 07:00, overnight. Sending 09:00 to 22:30.",
    true,
  ],
  [
    { sendStart: "06:00" },
    "Quiet 22:00 to 07:00, overnight. Sending 06:00 to 17:00.",
    true,
  ],
  [
    { quietStart: "12:00", quietEnd: "13:00" },
    "Quiet 12:00 to 13:00. Sending 09:00 to 17:00.",
    true,
  ],
  [
    { quietStart: "17:00", quietEnd: "23:00" },
    "Quiet 17:00 to 23:00. Sending 09:00 to 17:00.",
    false,
  ],
])("the hours in words: %j", (change, text, overlaps) => {
  expect(hoursOf(withField("schedule", change))).toEqual({ text, overlaps })
})

test("no words for hours that aren't all there, or are none", () => {
  expect(hoursOf(withField("schedule", { sendEnd: "" }))).toBeNull()
  expect(hoursOf(withField("schedule", { quietEnd: "22:00" }))).toBeNull()
})

test("the list says each section in one line, but never the legal name", () => {
  const lineOf = (id: SectionId) => summary(id, valueOf(id, GOOD[id]) as never)
  expect(IDS.map(lineOf)).toEqual([
    "Vaelor Ashbound · RuntimeDrift",
    "Only in proposals, contracts and invoices.",
    "Example Studio Ltd · Larkhaven",
    "1 offer, from $600",
    "$3,000 · $10,000 a month",
    "Europe/Berlin · quiet 22:00 to 07:00",
  ])
  expect(summary("identity", null)).toBeNull()
  expect(summary("offers", { items: [] })).toBeNull()
})

describe("what another device changed", () => {
  test("only the fields that differ", () => {
    const mine = withField("company", { isPastClient: "", postcode: "LK1" })
    expect(differences("company", GOOD.company, mine)).toEqual([
      { label: "Postcode", theirs: "Empty", mine: "LK1" },
      {
        label: "Mention the company as a past client",
        theirs: "On",
        mine: "Off",
      },
    ])
  })

  test("an offer changed, one more, one less", () => {
    const [second, third] = [
      { ...offer, offerId: "2", name: "Care plan" },
      { ...offer, offerId: "3", name: "" },
    ]
    const theirs = { fields: {}, offers: [offer, second] }
    const mine = {
      fields: {},
      offers: [
        { ...offer, from: "700" },
        { ...second, isRemoved: true },
        third,
      ],
    }
    expect(differences("offers", theirs, mine)).toEqual([
      {
        label: "Speed fix",
        theirs: "Speed fix: $600 to $1,200.50, 2 to 4 days",
        mine: "Speed fix: $700 to $1,200.50, 2 to 4 days",
      },
      {
        label: "Care plan",
        theirs: "Care plan: $600 to $1,200.50, 2 to 4 days",
        mine: "Not there",
      },
      {
        label: "New offer",
        theirs: "Not there",
        mine: "No name: $600 to $1,200.50, 2 to 4 days",
      },
    ])
  })

  test("their order too, when something else changed as well", () => {
    const [one, two] = [offer, { ...offer, offerId: newOffer().offerId }]
    const theirs = { fields: {}, offers: [two, { ...one, to: "2000" }] }
    const mine = { fields: {}, offers: [one, two] }
    const labels = differences("offers", theirs, mine).map((row) => row.label)
    expect(labels).toEqual(["Speed fix", "Order"])
    // Called the same, but not the same.
    const swapped = { fields: {}, offers: [two, one] }
    expect(differences("offers", swapped, mine)).toHaveLength(1)
  })

  test("only their order", () => {
    const second = { ...offer, offerId: "2", name: "Care plan" }
    const theirs = { fields: {}, offers: [offer, second] }
    const mine = { fields: {}, offers: [second, offer] }
    expect(differences("offers", theirs, mine)).toEqual([
      {
        label: "Order",
        theirs: "Speed fix, Care plan",
        mine: "Care plan, Speed fix",
      },
    ])
    expect(differences("offers", theirs, theirs)).toEqual([])
  })
})

test("a section nobody has is none", () => {
  expect(sectionOf("identity")?.title).toBe("Identity")
  expect(sectionOf("nothing")).toBeUndefined()
})
