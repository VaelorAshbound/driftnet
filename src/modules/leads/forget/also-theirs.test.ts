import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeEach, describe, expect, test } from "vite-plus/test"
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
