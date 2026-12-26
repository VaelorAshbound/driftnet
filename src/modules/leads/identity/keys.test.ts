import { describe, expect, test } from "vite-plus/test"
import { SightingInput } from "../record/sighting.ts"
import { compare, keysOf, type Reason } from "./keys.ts"

type Given = {
  source?: "map" | "jobicy" | "himalayas" | "hacker-news" | "bluesky"
  kind?: "business" | "person"
  name?: string
  website?: string
  email?: string
  profile?: { network: string; account: string }
  facts?: "place" | "job" | "post" | "launch" | "by-hand"
}

const keys = ({ source = "map", facts = "place", ...given }: Given) =>
  keysOf(
    { id: `sources-jobs.${source}`, name: source },
    SightingInput.parse({
      itemId: "1",
      seenAt: new Date("2026-12-01"),
      kind: "business",
      name: "Larkhaven Bakery",
      ...given,
      facts: { type: facts },
    })
  )

const site = (website: string, more: Given = {}): Given => ({
  website,
  ...more,
})
const job = (name: string, more: Given = {}): Given => ({
  source: "jobicy",
  facts: "job",
  name,
  ...more,
})
const hn = { network: "hacker-news", account: "jordansample" }

const SAME: [string, Given, Given][] = [
  ["marks on one letter", job("Phở Lark"), job("Pho Lark")],
  ["only an article", job("The"), job("the")],
  [
    "the same site",
    site("https://larkhaven.example"),
    site("https://larkhaven.example"),
  ],
  [
    "www or not",
    site("https://www.larkhaven.example"),
    site("https://larkhaven.example"),
  ],
  [
    "http or https",
    site("http://larkhaven.example"),
    site("https://larkhaven.example"),
  ],
  [
    "another page of it",
    site("https://larkhaven.example/menu?a=1#top"),
    site("https://larkhaven.example"),
  ],
  [
    "a part of the site",
    site("https://shop.larkhaven.example"),
    site("https://larkhaven.example"),
  ],
  [
    "capitals",
    site("HTTPS://LarkHaven.Example/"),
    site("https://larkhaven.example"),
  ],
  [
    "no https:// typed",
    site("larkhaven.example"),
    site("https://larkhaven.example"),
  ],
  [
    "a dot at the end",
    site("https://larkhaven.example./"),
    site("https://larkhaven.example"),
  ],
  [
    "a port",
    site("https://larkhaven.example:8443"),
    site("https://larkhaven.example"),
  ],
  [
    "letters with dots, written both ways",
    site("https://bäckerei.example"),
    site("https://xn--bckerei-5wa.example"),
  ],
  [
    "one shop under co.uk",
    site("https://larkhaven.co.uk/a"),
    site("https://www.larkhaven.co.uk"),
  ],
  [
    "a chain: one site, other names and places",
    site("https://larkhaven.example/leeds", { name: "Larkhaven Leeds" }),
    site("https://larkhaven.example/york", { name: "Larkhaven York" }),
  ],
  [
    "one shop of a shop builder",
    site("https://larkhaven.myshopify.com/a"),
    site("https://larkhaven.myshopify.com/b"),
  ],
  [
    "one site of a builder the public list lacks",
    site("https://larkhaven.weebly.com/a"),
    site("https://www.larkhaven.weebly.com"),
  ],
  [
    "one page of a social network",
    site("https://www.facebook.com/larkhaven"),
    site("https://m.facebook.com/Larkhaven/?ref=a"),
  ],
  [
    "its page by number",
    site("https://facebook.com/profile.php?id=100011112222"),
    site("https://facebook.com/people/Larkhaven/100011112222/"),
  ],
  [
    "a network that changed its name",
    site("https://twitter.com/larkhaven"),
    site("https://x.com/@LarkHaven"),
  ],
  [
    "a company page in another language",
    site("https://uk.linkedin.com/company/larkhaven"),
    site("https://www.linkedin.com/company/larkhaven/about"),
  ],
  [
    "one link page",
    site("https://linktr.ee/larkhaven"),
    site("https://linktr.ee/Larkhaven?x=1"),
  ],
  [
    "the same address, no site",
    { email: "Owner@Example.com" },
    { email: "owner@example.com", name: "Jordan Sample" },
  ],
  [
    "the same account, no site",
    { profile: hn },
    { profile: hn, name: "Another name" },
  ],
  [
    "one account, read by two sources",
    { profile: hn, source: "hacker-news" },
    { profile: hn, source: "bluesky" },
  ],
  [
    "a company one board names twice",
    job("Example Studio Ltd"),
    job("  EXAMPLE  studio, ltd. "),
  ],
]

const DIFFERENT: [string, Given, Given][] = [
  ["a plus counts", job("C++ Studio"), job("C Studio")],
  ["a letter that has a mark", job("Край"), job("Краи")],
  [
    "two sites, one name",
    site("https://larkhaven.example"),
    site("https://larkhaven-bakery.example"),
  ],
  [
    "two shops under co.uk",
    site("https://larkhaven.co.uk"),
    site("https://studio.co.uk", { name: "Studio" }),
  ],
  [
    "the same word under two endings",
    site("https://larkhaven.co.uk"),
    site("https://larkhaven.com"),
  ],
  [
    "two shops of a shop builder",
    site("https://larkhaven.myshopify.com"),
    site("https://studio.myshopify.com"),
  ],
  [
    "two sites of WordPress.com",
    site("https://larkhaven.wordpress.com"),
    site("https://studio.wordpress.com"),
  ],
  [
    "two sites of Squarespace",
    site("https://larkhaven.squarespace.com"),
    site("https://studio.squarespace.com"),
  ],
  [
    "two sites of Weebly",
    site("https://larkhaven.weebly.com"),
    site("https://studio.weebly.com"),
  ],
  [
    "two old Google Business sites",
    site("https://larkhaven.business.site"),
    site("https://studio.business.site"),
  ],
  [
    "two Google Sites",
    site("https://sites.google.com/view/larkhaven"),
    site("https://sites.google.com/view/studio"),
  ],
  [
    "two pages of one social network",
    site("https://facebook.com/larkhaven"),
    site("https://facebook.com/studio"),
  ],
  [
    "two Facebook pages by number",
    site("https://facebook.com/profile.php?id=100011112222"),
    site("https://facebook.com/profile.php?id=100011113333"),
  ],
  [
    "one handle on two networks",
    site("https://instagram.com/larkhaven"),
    site("https://tiktok.com/@larkhaven"),
  ],
  [
    "a company and a person of LinkedIn",
    site("https://linkedin.com/company/larkhaven"),
    site("https://linkedin.com/in/larkhaven"),
  ],
  [
    "two YouTube channels that differ in capitals",
    site("https://youtube.com/channel/UCaaaa"),
    site("https://youtube.com/channel/UCAAAA"),
  ],
  [
    "two link pages",
    site("https://linktr.ee/larkhaven"),
    site("https://linktr.ee/studio"),
  ],
  [
    "two accounts of a network we don't list",
    site("https://social.example/@larkhaven"),
    site("https://social.example/@studio"),
  ],
  [
    "two members of one server",
    site("https://social.example/users/larkhaven"),
    site("https://social.example/users/studio"),
  ],
  [
    "two people's pages of one university",
    site("https://uni.example/~jordan"),
    site("https://uni.example/~sam"),
  ],
  [
    "two apps in one store",
    site("https://apps.apple.com/us/app/lark/id111111111"),
    site("https://apps.apple.com/us/app/studio/id222222222"),
  ],
  [
    "two apps in the other store",
    site("https://play.google.com/store/apps/details?id=example.lark"),
    site("https://play.google.com/store/apps/details?id=example.studio"),
  ],
  [
    "two companies of one job site",
    site("https://jobs.lever.co/larkhaven"),
    site("https://jobs.lever.co/studio"),
  ],
  [
    "two free mail addresses",
    { email: "jordan@gmail.com", name: "Jordan" },
    { email: "sam@gmail.com", name: "Sam" },
  ],
  [
    "two accounts of one network",
    { profile: hn },
    { profile: { network: "hacker-news", account: "sam" }, name: "Sam" },
  ],
  [
    "accounts that differ in capitals",
    { profile: hn, name: "Jordan" },
    {
      profile: { network: "hacker-news", account: "JordanSample" },
      name: "Sam",
    },
  ],
  [
    "one handle at two networks",
    { profile: hn, name: "Jordan" },
    { profile: { network: "bluesky", account: "jordansample" }, name: "Sam" },
  ],
  [
    "two companies of one board",
    job("Example Studio Ltd"),
    job("Larkhaven Bakery"),
  ],
  ["two that a board doesn't name", job("Confidential"), job("confidential")],
  ["two names of nothing but signs", job("!!!"), job("???")],
  [
    "two short links",
    site("https://bit.ly/aaa", { name: "Larkhaven" }),
    site("https://bit.ly/bbb", { name: "Studio" }),
  ],
]

// The reasons: what both have.
const ASKS: [string, Given, Given, Reason[]][] = [
  [
    "a profile seen with two companies",
    site("https://larkhaven.example", { profile: hn }),
    site("https://studio.example", { profile: hn, name: "Studio" }),
    ["profile"],
  ],
  [
    "a profile, then the same with a site",
    { profile: hn, name: "Jordan" },
    site("https://studio.example", { profile: hn }),
    ["profile"],
  ],
  [
    "one address at two sites",
    site("https://larkhaven.example", { email: "owner@example.com" }),
    site("https://studio.example", { email: "owner@example.com" }),
    ["email"],
  ],
  [
    "an address, then the same with a site",
    { email: "owner@example.com", name: "Jordan" },
    site("https://studio.example", { email: "owner@example.com" }),
    ["email"],
  ],
  [
    "an address at the domain of a lead",
    { email: "jordan@larkhaven.example", name: "Jordan" },
    site("https://larkhaven.example"),
    ["website"],
  ],
  [
    "an address at a part of that domain",
    { email: "jordan@mail.larkhaven.co.uk", name: "Jordan" },
    site("https://larkhaven.co.uk"),
    ["website"],
  ],
  [
    "a studio that made the site",
    site("https://larkhaven.example", { email: "web@studio.example" }),
    site("https://studio.example", { name: "Studio" }),
    ["website"],
  ],
  [
    "one name, one of them without a site",
    { name: "Larkhaven Bakery" },
    site("https://larkhaven.example"),
    ["name"],
  ],
  [
    "one name, and an address where many have one",
    { email: "jordan@gmail.com" },
    site("https://larkhaven.example"),
    ["name"],
  ],
  [
    "one name on two boards",
    job("Example Studio Ltd"),
    job("Example Studio", { source: "himalayas" }),
    ["name"],
  ],
  [
    "one name with and without accents",
    { name: "Café Larkhaven" },
    { name: "Cafe Larkhaven" },
    ["name"],
  ],
  [
    "two people of one name",
    { kind: "person", name: "Jordan Sample", profile: hn },
    { kind: "person", name: "jordan sample", email: "jordan@example.com" },
    ["name"],
  ],
  [
    "one name, by hand twice",
    { name: "Larkhaven Bakery", facts: "by-hand" },
    { name: "Larkhaven Bakery", facts: "by-hand" },
    ["name"],
  ],
  [
    "two places of one name, no site",
    { name: "Larkhaven Bakery" },
    { name: "Larkhaven Bakery" },
    ["name"],
  ],
  [
    "one person's name on one board",
    job("Jordan Sample", { kind: "person" }),
    job("Jordan Sample", { kind: "person" }),
    ["name"],
  ],
  [
    "a page we can't read an account from",
    site("https://facebook.com/groups/larkhaven"),
    site("https://larkhaven.example"),
    ["name"],
  ],
]

test.each([
  "Confidential Client",
  "Confidential Inc",
  "Company Confidential",
  "Confidentiel",
  "Entreprise confidentielle",
  "Compagnie anonyme",
  "Private Employer",
  "Private Client",
  "Unknown Employer",
  "Company Name",
  "Not available",
  "Not provided",
  "Hidden",
  "Unnamed",
  "Client",
  "Anonymous Employer",
  "Undisclosed",
  "Not disclosed",
  "Not specified",
  "N/A",
  "Private Advertiser",
  "Private Company Ltd",
  "Our client",
  "Hiring Company",
  "Stealth AI Startup",
  "Startup",
  "Various",
  "TBD",
  "Self-employed",
])("many companies, one board: %s", (name) => {
  expect(compare(keys(job(name)), keys(job(name)))).toEqual([])
})

describe.each([
  ["same", SAME, "same"],
  ["different", DIFFERENT, []],
] as const)("%s", (_, pairs, expected) => {
  test.each(pairs)("%s", (_, a, b) => {
    expect(compare(keys(a), keys(b))).toEqual(expected)
    expect(compare(keys(b), keys(a))).toEqual(expected)
  })
})

describe("uncertain: a question, never a join", () => {
  test.each(ASKS)("%s", (_, a, b, reasons) => {
    expect(compare(keys(a), keys(b))).toEqual(reasons)
    expect(compare(keys(b), keys(a))).toEqual(reasons)
  })
})

describe("keysOf", () => {
  test("the surest key is the identity, the rest are hints", () => {
    const found = keys({
      website: "https://larkhaven.example",
      email: "web@studio.example",
      profile: hn,
    })
    expect(found).toEqual([
      { type: "domain", value: "larkhaven.example", isIdentity: true },
      { type: "email", value: "web@studio.example", isIdentity: false },
      { type: "profile", value: "hacker-news:jordansample", isIdentity: false },
      { type: "domain", value: "studio.example", isIdentity: false },
      { type: "name", value: "larkhaven bakery", isIdentity: false },
    ])
  })

  test("a key is there once: its own domain is no hint", () => {
    const found = keys({
      website: "https://larkhaven.example",
      email: "owner@larkhaven.example",
    })
    expect(found.filter(({ type }) => type === "domain")).toHaveLength(1)
  })

  test("a name alone recognises nobody", () => {
    expect(keys({ facts: "by-hand" })).toEqual([
      { type: "name", value: "larkhaven bakery", isIdentity: false },
    ])
  })
})
