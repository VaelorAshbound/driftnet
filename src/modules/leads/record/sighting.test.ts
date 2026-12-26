import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  test,
  vi,
} from "vite-plus/test"
import { SightingInput, type Sighting } from "./sighting.ts"
import type { SightingFields } from "../contract.ts"

const NOW = new Date("2026-12-25T12:00:00Z")
beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] })
})
afterEach(() => {
  vi.useRealTimers()
})

const at = (code: number) => String.fromCodePoint(code)
const given = {
  itemId: "42",
  seenAt: new Date("2026-12-01"),
  kind: "business",
  name: "Larkhaven Bakery",
  facts: { type: "place" },
}
const read = (more: object) => SightingInput.parse({ ...given, ...more })
const isRefused = (more: object) =>
  !SightingInput.safeParse({ ...given, ...more }).success

test("what wasn't parsed isn't a Sighting", () => {
  expectTypeOf<SightingFields>().not.toExtend<Sighting>()
  expectTypeOf<Sighting>().toExtend<SightingFields>()
  expectTypeOf(SightingInput.parse(given)).toExtend<Sighting>()
})

test("everything a source can say comes through", () => {
  const all: SightingFields = {
    itemId: "42",
    seenAt: new Date("2026-12-01"),
    kind: "business",
    name: "Larkhaven Bakery",
    website: "https://larkhaven.example/",
    email: "owner@example.com",
    profile: {
      network: "hacker-news",
      account: "jordansample",
      name: "Jordan Sample",
      url: "https://social.example/jordansample",
    },
    country: "CA",
    category: "hair_salon",
    title: "We need a new site",
    text: "First line\nSecond line",
    url: "https://social.example/item/42",
    postedAt: new Date("2026-11-30"),
    facts: {
      type: "place",
      address: "1 Sample Street",
      city: "Larkhaven",
      region: "ON",
      phone: "+1 555 0100",
    },
  }
  expect(SightingInput.parse(all)).toEqual(all)
})

describe("refused", () => {
  test.each([
    ["no name", { name: undefined }],
    ["a name of spaces", { name: " \n " }],
    ["a name nobody sees", { name: at(0x20_0b) }],
    ["no item id", { itemId: undefined }],
    ["an empty item id", { itemId: "" }],
    ["a long item id: cut, it could be another's", { itemId: "a".repeat(201) }],
    ["an item id with hidden characters", { itemId: `4${at(0x20_0b)}2` }],
    ["an item id of two lines", { itemId: "4\n2" }],
    ["an item id with a space at its end", { itemId: "42 " }],
    ["half a character in the item id", { itemId: "4\uD83D" }],
    ["no day", { seenAt: undefined }],
    ["a day that isn't one", { seenAt: new Date(Number.NaN) }],
    ["a day before computers", { seenAt: new Date("0001-01-01") }],
    ["another kind", { kind: "robot" }],
    ["facts we don't know", { facts: { type: "rumour" } }],
  ])("%s", (_, more) => {
    expect(isRefused(more)).toBe(true)
  })
})

describe("left out, and the sighting stays", () => {
  test.each([
    ["website", "javascript:alert(1)"],
    ["website", "coming soon"],
    ["website", 42],
    ["url", "javascript:alert(1)"],
    ["url", "/relative"],
    ["email", "not an address"],
    ["email", `${"a".repeat(250)}@example.com`],
    ["country", "Canada"],
    ["country", "ß"],
    ["category", "Hair Salon!"],
    ["title", "  "],
    ["text", at(0)],
    ["postedAt", new Date(Number.NaN)],
    ["postedAt", new Date("0001-01-01")],
    ["profile", { network: "Not A Slug", account: "a" }],
    ["profile", { network: "hacker-news", account: "" }],
    ["profile", { network: "hacker-news", account: "a".repeat(201) }],
  ])("%s: %j", (field, value) => {
    expect(read({ [field]: value })).toEqual(given)
  })

  test("a link of the profile, and the profile stays", () => {
    const profile = { network: "hacker-news", account: "jordansample" }
    expect(
      read({ profile: { ...profile, url: "javascript:alert(1)" } }).profile
    ).toEqual(profile)
  })

  test("a hidden character in the name of a profile", () => {
    const profile = { network: "hacker-news", account: "jordansample" }
    const name = `Jordan${at(0x20_0b)} Sample`
    expect(read({ profile: { ...profile, name } }).profile).toEqual({
      ...profile,
      name: "Jordan Sample",
    })
  })

  test("one fact, and the others stay", () => {
    const facts = { type: "place", city: "Larkhaven" }
    expect(read({ facts: { ...facts, phone: 555 } }).facts).toEqual(facts)
  })

  test("what isn't asked for", () => {
    expect(read({ password: "secret" })).toEqual(given)
  })
})

describe("cleaned", () => {
  test("a name is one line", () => {
    expect(read({ name: ` Larkhaven\r\n\t Bakery${at(0)} ` }).name).toBe(
      "Larkhaven Bakery"
    )
  })

  test("hidden characters go, the two that join letters stay", () => {
    const [hidden, joins] = [at(0x20_2e), at(0x20_0d)]
    const text = `pay${hidden}pal a${joins}b`
    expect(read({ name: text, title: text, text })).toMatchObject({
      name: `paypal a${joins}b`,
      title: `paypal a${joins}b`,
      text: `paypal a${joins}b`,
    })
  })

  test("lines of a text stay, other control characters go", () => {
    expect(read({ text: `a\r\nb\tc${at(0)}${at(7)}` }).text).toBe("a\nb\tc")
  })

  test("half characters go", () => {
    expect(read({ name: "Lark\uD83D haven" }).name).toBe("Lark haven")
    // One spelling for each letter, or a search would miss it.
    expect(read({ name: "Mu\u0308ller" }).name).toBe("M\u00fcller")
  })

  test.each([
    ["name", 200],
    ["title", 300],
    ["text", 8000],
  ] as const)("%s: at most %i, never half a character", (field, max) => {
    const long = "a".repeat(max - 1) + "😀"
    expect(read({ [field]: long })[field]).toBe("a".repeat(max - 1))
    expect(read({ [field]: "a".repeat(max) })[field]).toHaveLength(max)
  })

  test("the country in capitals, the address in small letters", () => {
    expect(read({ country: "ca", email: " Owner@Example.com " })).toMatchObject(
      { country: "CA", email: "owner@example.com" }
    )
  })

  test("no day later than now", () => {
    const later = new Date("2027-01-01")
    expect(read({ seenAt: later, postedAt: later })).toMatchObject({
      seenAt: NOW,
      postedAt: NOW,
    })
  })
})

describe("long text from strangers takes no time", () => {
  const LONG = 200_000
  test.each([
    ["spaces", " ".repeat(LONG)],
    ["spaces, then a letter", `${" ".repeat(LONG)}a`],
    ["a letter, spaces, a letter", `a${" ".repeat(LONG)}a`],
    ["line ends", "\r\n".repeat(LONG / 2)],
    ["hidden characters", at(0x20_0b).repeat(LONG)],
    ["half characters", "\uD83D".repeat(LONG)],
    ["dots", "a.".repeat(LONG / 2)],
    ["marks above a letter", `a${"\u0301\u0316".repeat(LONG / 2)}`],
    ["at signs", "@".repeat(LONG)],
    ["slashes", `https://larkhaven.example${"/".repeat(LONG)}`],
  ])("%s", (_, long) => {
    const start = performance.now()
    SightingInput.safeParse({
      ...given,
      itemId: long,
      name: long,
      website: long,
      email: long,
      profile: { network: long, account: long, name: long, url: long },
      country: long,
      category: long,
      title: long,
      text: long,
      url: long,
      facts: { type: "place", address: long, city: long, phone: long },
    })
    expect(performance.now() - start).toBeLessThan(500)
  })
})
