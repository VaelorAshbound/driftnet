import { call } from "@orpc/server"
import type { PGlite, Results } from "@electric-sql/pglite"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeEach, describe, expect, test, vi } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { recordSightings, SightingInput, type Source } from "#/modules/leads"
import { ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { leadsRouter } from "../api/router.ts"
import type { LeadId } from "../contract.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
const access = { hashKey: () => "made up", sources: [map] }
const { lead, same } = leadsRouter(access)

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})
const on = () => ({ context: ownersCall({ db }) })
const ask = (leadId: LeadId) => call(lead.alsoTheirs, { leadId }, on())
/** Who, and by what. */
async function others(leadId: LeadId) {
  const answer = await ask(leadId)
  return answer.others.map(({ other, because }) => [other.name, ...because])
}

async function find(name: string, more: object) {
  const [answer] = await recordSightings({ db, leads: access }, map, [
    SightingInput.parse({
      itemId: name,
      seenAt: new Date("2026-06-01"),
      kind: "business",
      name,
      facts: { type: "place" },
      ...more,
    }),
  ])
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}
const web = (website: string) => ({ website: `https://${website}` })
const email = "owner@mail.example"
const account = (name: string, url?: string) => ({
  profile: { network: "forum", account: name, ...(url && { url }) },
})

describe("lead.alsoTheirs", () => {
  test.each<[string, object, object, string[]]>([
    [
      "an address",
      { ...web("bakery.example"), email },
      { ...web("cafe.example"), email },
      ["email"],
    ],
    [
      "an account",
      { ...web("bakery.example"), ...account("jordan") },
      { ...web("cafe.example"), ...account("jordan") },
      ["profile"],
    ],
    [
      "both, the surest first",
      { ...web("bakery.example"), email, ...account("jordan") },
      { ...web("cafe.example"), email, ...account("jordan") },
      ["profile", "email"],
    ],
    [
      "mail at their site",
      web("bakery.example"),
      { email: "orders@bakery.example" },
      ["website"],
    ],
    [
      "their site, spelled another way",
      web("lark.substack.com"),
      web("substack.com/@lark"),
      ["website"],
    ],
    [
      "their address, with a tag",
      { ...web("bakery.example"), email: "owner+bakery@mail.example" },
      { ...web("cafe.example"), email },
      ["email"],
    ],
    [
      "the page that their account links to",
      account("jordan", "https://instagram.com/lark"),
      web("instagram.com/lark"),
      ["website"],
    ],
  ])("another with %s", async (_, theirs, more, because) => {
    const one = await find("One", theirs)
    await find("Two", more)
    await find("Nobody", web("other.example"))
    expect(await others(one)).toEqual([["Two", ...because]])
  })

  /** Whoever of the two asks, the other one is named. */
  test.each<[string, object, object, string]>([
    [
      "a page that only an account links to",
      web("social.example/@lark"),
      account("1234", "https://social.example/@lark"),
      "website",
    ],
    [
      "two accounts that link to one page",
      account("jordan", "https://instagram.com/lark"),
      account("sam", "https://instagram.com/lark/reels"),
      "website",
    ],
    [
      "a member's page, written another way by an account",
      web("social.example/@lark"),
      account("1234", "https://social.example/users/lark"),
      "website",
    ],
    [
      "a newsletter that an account links to",
      web("lark.substack.com"),
      account("1234", "https://open.substack.com/pub/lark"),
      "website",
    ],
    ["one preview", web("t.me/s/lark"), web("t.me/s/lark"), "website"],
    ["one guess", web("youtube.com/lark"), web("youtube.com/lark"), "website"],
    ["a guess", web("youtube.com/lark"), web("youtube.com/@Lark"), "website"],
    [
      "one page of a delivery service",
      web("doordash.com/store/lark-1"),
      web("doordash.com/store/lark-1"),
      "website",
    ],
    [
      "a newsletter",
      web("lark.substack.com"),
      web("open.substack.com/pub/lark"),
      "website",
    ],
    [
      "dots and a tag at Gmail",
      { ...web("bakery.example"), email: "jordan@gmail.com" },
      { ...web("cafe.example"), email: "Jor.dan+cafe@googlemail.com" },
      "email",
    ],
    ["an @", account("lark"), account("@Lark"), "profile"],
    [
      "an account that is a link, with / at its end",
      account("https://social.example/u/lark/"),
      { ...account("https://social.example/u/lark/"), ...web("cafe.example") },
      "profile",
    ],
    [
      "a coded @",
      web("social.example/@lark"),
      account("1234", "https://social.example/%40lark"),
      "website",
    ],
    [
      "accounts with the very same link, which names nobody",
      account("lark", "https://doordash.com/store/lark-1"),
      account("1234", "https://doordash.com/store/lark-1"),
      "website",
    ],
    [
      "a site for phones",
      web("one.example/@one"),
      web("m.one.example/@one"),
      "website",
    ],
  ])("both ways: %s", async (_, first, second, because) => {
    const one = await find("One", first)
    const two = await find("Two", second)
    await find("Nobody", web("other.example"))
    expect(await others(one)).toEqual([["Two", because]])
    expect(await others(two)).toEqual([["One", because]])
  })

  test("a website that the owner gave it, also before it was joined", async () => {
    const website = "https://t.me/s/lark"
    const one = await find("One", web("t.me/s/lark"))
    // The older one stays, with the website it has.
    const three = await find("Three", { ...web("bar.example"), email })
    const two = await find("Two", web("cafe.example"))
    await call(
      lead.update,
      { leadId: two, patch: { website }, expectedVersion: 1 },
      on()
    )
    expect(await others(one)).toEqual([["Two", "website"]])
    expect(await others(two)).toEqual([["One", "website"]])
    const { leadId } = await call(
      same.join,
      { leadId: three, otherId: two },
      on()
    )
    const { others: found } = await ask(one)
    expect(found.map(({ other }) => other.leadId)).toEqual([leadId])
  })

  test("members of their site don't push out who is really theirs", async () => {
    const one = await find("One", web("social.example"))
    await find("Two", { email: "orders@social.example" })
    for (let nth = 1; nth <= 21; nth += 1)
      await find(`Member ${nth}`, web(`social.example/@member${nth}`))
    expect(await others(one)).toEqual([["Two", "website"]])
  })

  test("a website that the owner has changed since is still in what was found", async () => {
    const link = web("doordash.com/store/lark-1")
    const one = await find("One", link)
    const two = await find("Two", link)
    const patch = web("cafe.example")
    await call(lead.update, { leadId: two, patch, expectedVersion: 1 }, on())
    expect(await others(one)).toEqual([["Two", "website"]])
  })

  test("known by a name alone: nobody, not everybody", async () => {
    const { leadId } = (await call(
      lead.add,
      { entryId: newId<"Entry">(), name: "lark.example" },
      on()
    )) as { leadId: LeadId }
    await find("Two", web("lark.example"))
    await find("Three", { ...web("cafe.example"), email })
    expect(await ask(leadId)).toEqual({ others: [], hasMore: false })
  })

  test("signs that mean something to the database are only signs", async () => {
    const one = await find("One", account("a%_\\'); --"))
    await find("Two", account("abc'); --"))
    expect(await others(one)).toEqual([])
    await find("Three", { ...account("a%_\\'); --"), ...web("cafe.example") })
    expect(await others(one)).toEqual([["Three", "profile"]])
  })

  test.each<[string, object, object]>([
    ["a name", web("bakery.example"), web("cafe.example")],
    [
      "a mail service",
      { ...web("bakery.example"), email: "one@gmail.com" },
      { ...web("cafe.example"), email: "two@gmail.com" },
    ],
    [
      "the place where both have their mail",
      { ...web("bakery.example"), email: "one@mail.example" },
      { ...web("cafe.example"), email: "two@mail.example" },
    ],
    [
      "the company they write from",
      { email: "jordan@bakery.example" },
      web("bakery.example"),
    ],
    [
      "a network",
      account("jordan", "https://social.example/@jordan"),
      web("social.example/@sam"),
    ],
    [
      "a network that they are on",
      web("social.example"),
      account("sam", "https://social.example/user?id=sam"),
    ],
    [
      "a site that they have a page on",
      web("social.example"),
      web("social.example/@sam"),
    ],
    ["a university", web("university.example"), web("university.example/~sam")],
    [
      "a delivery service",
      web("doordash.com/store/lark-1"),
      web("doordash.com/store/lark-12"),
    ],
    ["the front of a service", web("doordash.com"), web("doordash.com")],
    ["a name that is part of another", account("lark"), account("larkhaven")],
    [
      "an address that is part of another",
      { email: "ann@mail.example" },
      { email: "joann@mail.example" },
    ],
  ])("not for %s alone", async (_, theirs, more) => {
    const one = await find("Same name", theirs)
    await find("Same name", { ...more, itemId: "Another" })
    expect(await ask(one)).toEqual({ others: [], hasMore: false })
  })

  test("also when they were said to be two, and when it was dismissed", async () => {
    const one = await find("One", { ...web("bakery.example"), email })
    const two = await find("Two", { ...web("cafe.example"), email })
    await call(same.refuse, { leadId: one, otherId: two }, on())
    await call(
      lead.setStatus,
      { leadId: two, status: "dismissed", expectedVersion: 1 },
      on()
    )
    const { others: found } = await ask(one)
    expect(found).toMatchObject([
      { other: { leadId: two, status: "dismissed" }, because: ["email"] },
    ])
  })

  test("what a joined one brought is theirs, and it isn't named itself", async () => {
    const one = await find("One", web("bakery.example"))
    const joined = await find("Joined", { ...web("cafe.example"), email })
    const two = await find("Two", { ...web("bar.example"), email })
    await call(same.join, { leadId: one, otherId: joined }, on())
    expect(await others(one)).toEqual([["Two", "email"]])
    expect(await others(joined)).toEqual([["Two", "email"]])
    // The other way round it is the one that stayed.
    expect(await others(two)).toEqual([["One", "email"]])
  })

  test("the surest first, then the newest; at most 20, and it says so", async () => {
    const one = await find("One", {
      ...web("bakery.example"),
      email,
      ...account("jordan"),
    })
    await find("Surest", { ...web("cafe.example"), ...account("jordan") })
    for (let nth = 1; nth <= 19; nth += 1)
      await find(`Branch ${nth}`, { ...web(`branch-${nth}.example`), email })
    const all = await ask(one)
    expect(all.hasMore).toBe(false)
    expect(all.others).toHaveLength(20)
    expect(all.others.slice(0, 2).map(({ other }) => other.name)).toEqual([
      "Surest",
      "Branch 19",
    ])
    await find("Branch 20", { ...web("branch-20.example"), email })
    const some = await ask(one)
    expect(some.hasMore).toBe(true)
    expect(some.others).toHaveLength(20)
    expect(some.others[0]?.other.name).toBe("Surest")
  })

  test("an account before an address, an address before a site", async () => {
    const one = await find("One", {
      ...web("bakery.example"),
      email,
      ...account("jordan"),
    })
    await find("Account", { ...web("a.example"), ...account("jordan") })
    await find("Address", { ...web("b.example"), email })
    await find("Site", { email: "orders@bakery.example" })
    expect(await others(one)).toEqual([
      ["Account", "profile"],
      ["Address", "email"],
      ["Site", "website"],
    ])
  })

  test("a link that names nobody: only the very same one is read", async () => {
    const one = await find("One", web("doordash.com/store/lark-1"))
    await find("Two", { ...web("cafe.example"), ...account("sam") })
    const { $client } = db as PgliteDatabase & { $client: PGlite }
    const query = vi.spyOn($client, "query")
    expect(await others(one)).toEqual([])
    const read = await Promise.all(
      query.mock.results.map(({ value }) => value as Promise<Results>)
    )
    expect(JSON.stringify(read)).not.toContain("cafe.example")
  })

  test("nothing is changed, and nobody is there once it is deleted", async () => {
    const one = await find("One", { ...web("bakery.example"), email })
    const two = await find("Two", { ...web("cafe.example"), email })
    expect(await others(one)).toEqual(await others(one))
    await call(lead.erase, { leadId: two, isByRequest: true }, on())
    expect(await others(one)).toEqual([])
    await expect(ask(two)).rejects.toMatchObject({ code: "NOT_FOUND" })
    await expect(ask(newId<"Lead">())).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
  })
})
