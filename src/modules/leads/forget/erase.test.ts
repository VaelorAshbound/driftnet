import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq, sql } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  addLeadEvent,
  moveLead,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { callOf, ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import type { LeadId } from "../contract.ts"
import { leads, leadTombstones } from "../schema.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
const board: Source = { id: "sources-jobs.board", name: "The board" }
let key: string | undefined
const access = { hashKey: () => key, sources: [map, board] }
const { lead: procedures, note, same } = leadsRouter(access)

let db: PgliteDatabase
beforeEach(async () => {
  key = "made up"
  db = await freshDatabase()
})
const on = () => ({ context: ownersCall({ db }) })
const erase = (leadId: LeadId, isByRequest = false) =>
  call(procedures.erase, { leadId, isByRequest }, on())
const add = (entry: { website?: string; name?: string }) =>
  call(procedures.add, { entryId: newId<"Entry">(), ...entry }, on())

const JUNE = (day: number) => new Date(Date.UTC(2026, 5, day))
const recordOne = async (name: string, more: object = {}, source = map) => {
  const [answer] = await recordSightings({ db, leads: access }, source, [
    SightingInput.parse({
      itemId: name,
      seenAt: JUNE(1),
      kind: "business",
      name,
      facts: { type: "place" },
      ...more,
    }),
  ])
  return answer
}
async function find(name: string, more: object = {}, source = map) {
  const answer = await recordOne(name, more, source)
  if (!answer?.ok) throw new Error(`refused: ${answer?.reason}`)
  return answer.leadId
}
const site = (name: string) => ({ website: `https://${name}.example/` })
const profile = { network: "hacker-news", account: "jordansample" }
const DISMISSED = { ok: false, reason: "DISMISSED" }
const ON_REQUEST = { ok: false, reason: "DELETED_ON_REQUEST" }

/** Every table of leads but the tombstones, by name, with how many rows. */
async function rowsLeft() {
  const { rows } = await db.execute<{ name: string }>(
    sql`select table_name as name from information_schema.tables where table_schema = 'public' and (table_name = 'leads' or table_name like 'lead\\_%') and table_name <> 'lead_tombstones' order by 1`
  )
  const counts: Record<string, number> = {}
  for (const { name } of rows) {
    const { rows: found } = await db.execute<{ many: number }>(
      sql`select count(*)::int as many from ${sql.identifier(name)}`
    )
    counts[name] = found[0]?.many ?? NaN
  }
  return counts
}

describe("lead.erase", () => {
  test("nothing of it is left, nor of those joined into it", async () => {
    const one = await find("Marked one", { ...site("marked"), profile })
    const two = await find("Marked two", { email: "marked@two.example" })
    const other = await find("Marked other", { profile })
    await call(same.refuse, { leadId: one, otherId: other }, on())
    await call(same.join, { leadId: one, otherId: two }, on())
    await call(
      note.save,
      { leadId: one, noteId: newId<"Note">(), text: "Hi", expectedVersion: 0 },
      on()
    )
    await moveLead(db, {
      leadId: one,
      to: "contacted",
      by: "outreach",
      at: JUNE(2),
    })
    expect(Object.values(await rowsLeft())).not.toContain(0)
    await db.delete(leads).where(eq(leads.id, other))
    expect(await erase(one)).toEqual({ erased: true })
    const left = await rowsLeft()
    expect(Object.keys(left).length).toBeGreaterThan(6)
    expect(new Set(Object.values(left))).toEqual(new Set([0]))
  })

  test("the old id of a joined one deletes them all", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    await call(same.join, { leadId: one, otherId: two }, on())
    expect(await erase(two)).toEqual({ erased: true })
    expect(await db.$count(leads)).toBe(0)
  })

  test("no other lead goes with it", async () => {
    const other = await find("Other", { profile })
    await erase(await find("One", { ...site("one"), profile }))
    const [left, ...more] = await db.select({ id: leads.id }).from(leads)
    expect([left?.id, more]).toEqual([other, []])
  })

  test("twice, or one that never was: nothing left to do", async () => {
    const one = await find("One")
    await erase(one)
    expect(await erase(one)).toEqual({ erased: false })
    expect(await erase(newId<"Lead">())).toEqual({ erased: false })
  })

  test("what stays says nothing about them", async () => {
    await erase(
      await find("Marked", {
        website: "https://marked.example/",
        email: "marked@mail.example",
        profile: { network: "bluesky", account: "marked" },
      }),
      true
    )
    const stones = await db.select().from(leadTombstones)
    expect(stones.length).toBeGreaterThan(3)
    for (const stone of stones)
      expect(stone).toEqual({
        hash: expect.stringMatching(/^[\w-]{43}$/),
        reason: "on-request",
        day: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
      })
    expect(JSON.stringify(stones)).not.toMatch(/marked/i)
    // Nor does the same one with another key.
    const [before] = stones
    key = "another"
    await erase(await find("Marked", { itemId: "b", ...site("marked") }), true)
    expect(
      (await db.select().from(leadTombstones)).filter(
        ({ hash }) => hash === before?.hash
      )
    ).toHaveLength(1)
  })

  test("nobody but the owner", async () => {
    const one = await find("One")
    const theirs = { leadId: one, isByRequest: false }
    await expect(
      call(procedures.erase, theirs, { context: callOf({ db }) })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" })
  })

  test.each([
    [true, "on-request"],
    [false, "deleted"],
  ])("logged once, with the reason (%s: %s)", async (isByRequest, reason) => {
    const one = await find("Marked", site("marked"))
    const logs = captureLogs()
    await erase(one, isByRequest)
    await erase(one, isByRequest)
    expect(logs.lines).toHaveLength(1)
    logs.expectLogged("leads.lead.erased", {
      level: "info",
      leadId: one,
      reason,
    })
    expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
  })
})

describe("without a request", () => {
  test("a source can't bring it back, by its site or its item", async () => {
    await erase(await find("One", site("one")))
    expect(await recordOne("One", site("one"))).toEqual(DISMISSED)
    expect(await recordOne("Else", site("one"), board)).toEqual(DISMISSED)
    expect(await db.$count(leads)).toBe(0)
    // A place that never had a site.
    await erase(await find("No site"))
    expect(await recordOne("No site")).toEqual(DISMISSED)
    // The same name somewhere else is somebody else.
    expect(await recordOne("Other", { name: "No site" })).toMatchObject({
      ok: true,
    })
  })

  test("only what makes it the same: a hint they share doesn't count", async () => {
    await erase(await find("One", { ...site("one"), profile }))
    expect(await recordOne("Two", { ...site("two"), profile })).toMatchObject({
      ok: true,
      isNewLead: true,
    })
  })

  test("nor does one that was known by what others only share", async () => {
    await erase(await find("One", { profile }))
    expect(await recordOne("Two", { ...site("two"), profile })).toMatchObject({
      ok: true,
      isNewLead: true,
    })
  })

  test("the owner can, and then its sources can too", async () => {
    await erase(await find("One", site("one")))
    const { result } = await add(site("one"))
    expect(result).toBe("added")
    // Also with what it was deleted with.
    expect(await recordOne("One", site("one"))).toMatchObject({ ok: true })
    expect(await recordOne("Else", site("one"), board)).toMatchObject({
      ok: true,
      isNewLead: false,
    })
  })

  test("nor when another lead gets that site", async () => {
    await erase(await find("One", site("one")))
    const two = await find("Two")
    await call(
      procedures.update,
      { leadId: two, patch: site("one"), expectedVersion: 1 },
      on()
    )
    expect(await recordOne("Else", site("one"), board)).toMatchObject({
      ok: true,
      leadId: two,
    })
    // And stays free when that one moves on.
    await call(
      procedures.update,
      { leadId: two, patch: site("two"), expectedVersion: 2 },
      on()
    )
    expect(await recordOne("New", site("one"), board)).toMatchObject({
      ok: true,
      isNewLead: true,
    })
  })

  test("one that was dismissed once, and is gone: it says so", async () => {
    await erase(await find("One", site("one")))
    await db.update(leadTombstones).set({ reason: "dismissed" })
    const logs = captureLogs()
    expect(await add(site("one"))).toMatchObject({ result: "was-dismissed" })
    // It isn't moved: it is a new one.
    expect(logs.lines.map(({ event }) => event)).toEqual(["leads.lead.added"])
    expect(await db.$count(leadTombstones)).toBe(1)
  })
})

describe("they asked for it", () => {
  beforeEach(async () => {
    const one = await find("One", {
      ...site("one"),
      profile,
      email: "jordan@gmail.com",
    })
    // It had other ones too.
    await call(
      procedures.update,
      { leadId: one, patch: site("second"), expectedVersion: 1 },
      on()
    )
    await find("One", { ...site("third"), seenAt: JUNE(3), profile })
    await erase(one, true)
  })

  test.each([
    ["its first site", site("one")],
    ["the one the owner gave", site("second")],
    ["one its source said later", site("third")],
    ["a page of it", { website: "http://www.one.example/shop" }],
    ["its account, with a new site", { ...site("new"), profile }],
    [
      "its address, with a new site",
      { ...site("new"), email: "jordan@gmail.com" },
    ],
    ["an address at its site", { email: "hello@one.example" }],
  ])("no source brings it back: %s", async (_, more) => {
    expect(await recordOne("New", more, board)).toEqual(ON_REQUEST)
    expect(await db.$count(leads)).toBe(0)
  })

  test("a site of before that is also their mail's", async () => {
    const own = { ...site("own"), email: "hello@own.example" }
    const leadId = await find("Own", own)
    await call(
      procedures.update,
      { leadId, patch: site("newer"), expectedVersion: 1 },
      on()
    )
    await erase(leadId, true)
    expect(await recordOne("New", site("own"), board)).toEqual(ON_REQUEST)
  })

  const email = "hello@own.example"
  const update = (leadId: LeadId, expectedVersion: number, name: string) =>
    call(
      procedures.update,
      { leadId, patch: site(name), expectedVersion },
      on()
    )
  test.each<[string, () => Promise<LeadId>]>([
    [
      "once, and it still shows",
      async () => {
        await find("Own", { email })
        await find("Own", { email, ...site("own"), seenAt: JUNE(2) })
        return find("Own", { email, seenAt: JUNE(3) })
      },
    ],
    [
      "once, of one that was joined into another",
      async () => {
        const older = await find("Older")
        const own = await find("Own", { email, ...site("own") })
        await find("Own", { email, seenAt: JUNE(2) })
        await call(same.join, { leadId: older, otherId: own }, on())
        return older
      },
    ],
    [
      "until the owner put it right",
      async () => {
        const own = await find("Own", { email, ...site("own") })
        await update(own, 1, "right")
        return find("Own", { email, seenAt: JUNE(2) })
      },
    ],
    [
      "by the owner, who then put it right",
      async () => {
        const own = await find("Own", { email })
        await update(own, 1, "own")
        await update(own, 2, "right")
        return own
      },
    ],
  ])("a site that is also their mail's, said %s", async (_, make) => {
    await erase(await make(), true)
    expect(await recordOne("New", site("own"), board)).toEqual(ON_REQUEST)
  })

  test("a mail service as a website keeps nobody else out", async () => {
    const website = "http://www.gmail.com/"
    await erase(await find("Own", { website, email: "own@gmail.com" }), true)
    const others = [
      { email: "someone@gmail.com" },
      { email: "else@gmail.com", ...site("else") },
      { website },
    ]
    for (const [index, more] of others.entries())
      expect(await recordOne(`${index}`, more, board)).toMatchObject({
        ok: true,
        isNewLead: true,
      })
  })

  test("the page of an account, by whichever of the two comes", async () => {
    const page = "https://linkedin.com/in/jordan-sample"
    const account = {
      profile: { network: "linkedin", account: "77", url: page },
    }
    await erase(await find("By account", account), true)
    expect(await recordOne("New", { website: page }, board)).toEqual(ON_REQUEST)

    const other = "https://linkedin.com/in/sam-sample"
    await erase(await find("By page", { website: other }), true)
    const again = {
      profile: { network: "linkedin", account: "78", url: other },
    }
    expect(await recordOne("New", again, board)).toEqual(ON_REQUEST)
  })

  test("an account's link to a site of many keeps nobody else out", async () => {
    const account = (name: string) => ({
      profile: {
        network: "forum",
        account: name,
        url: `https://forum.example/members/${name}`,
      },
    })
    await erase(await find("Own", account("jordan")), true)
    expect(await recordOne("New", account("sam"), board)).toMatchObject({
      ok: true,
      isNewLead: true,
    })
  })

  test("a page the owner gave, and then changed", async () => {
    const page = { website: "https://facebook.com/larkhaven" }
    const leadId = await find("Page")
    for (const [index, patch] of [page, site("newer")].entries())
      await call(
        procedures.update,
        { leadId, patch, expectedVersion: index + 1 },
        on()
      )
    await erase(leadId, true)
    expect(await recordOne("New", page, board)).toEqual(ON_REQUEST)
  })

  test("nor does its item, whatever it shows now", async () => {
    expect(await recordOne("One", site("new"))).toEqual(ON_REQUEST)
  })

  test("nor the form, and it stays so", async () => {
    const entry = { entryId: newId<"Entry">(), ...site("one") }
    const logs = captureLogs()
    for (let i = 0; i < 2; i += 1)
      expect(await call(procedures.add, entry, on())).toEqual({
        result: "deleted-on-request",
      })
    // The second time was the same entry.
    expect(logs.lines.map(({ event }) => event)).toEqual([
      "leads.add.refused",
      "foundation.idempotency.replayed",
    ])
    expect(await db.$count(leads)).toBe(0)
    expect(await recordOne("New", site("one"), board)).toEqual(ON_REQUEST)
  })

  test("nor another lead's website", async () => {
    const two = await find("Two")
    const logs = captureLogs()
    const patch = { name: "Mine", ...site("one") }
    expect(
      await call(
        procedures.update,
        { leadId: two, patch, expectedVersion: 1 },
        on()
      )
    ).toEqual({ result: "deleted-on-request" })
    const [row] = await db.select().from(leads)
    expect(row).toMatchObject({ name: "Two", website: null, version: 1 })
    logs.expectLogged("leads.update.refused", {
      leadId: two,
      reason: "on-request",
    })
    expect(logs.lines).toHaveLength(1)
  })

  test("others at the same mail service, or with that name, may come", async () => {
    expect(
      await recordOne("One more", { name: "One", email: "someone@gmail.com" })
    ).toMatchObject({ ok: true, isNewLead: true })
    expect(await add({ name: "One" })).toMatchObject({ result: "added" })
  })

  test("a known lead that now shows theirs is left as it is", async () => {
    await find("Two", site("two"))
    expect(
      await recordOne("Two", { ...site("two"), profile, seenAt: JUNE(8) })
    ).toEqual(ON_REQUEST)
    const [row] = await db.select().from(leads)
    expect(row?.lastSeenAt).toEqual(JUNE(1))
  })
})

describe("they asked for it, and come spelled another way", () => {
  const web = (website: string) => ({ website: `https://${website}` })
  const onGithub = (account: string, url?: string) => ({
    profile: { network: "github", account, ...(url && { url }) },
  })
  test.each<[string, object, object]>([
    ["a member's page on it", web("one.example"), web("one.example/@one")],
    ["a home on it", web("one.example"), web("shop.one.example/~one/a")],
    [
      "a part of their page",
      web("instagram.com/larkhaven"),
      web("instagram.com/Larkhaven/reels/"),
    ],
    [
      "their page, when a part of it was the website",
      web("instagram.com/larkhaven/reels/"),
      web("instagram.com/larkhaven"),
    ],
    [
      "a name of two letters",
      web("instagram.com/hm"),
      web("instagram.com/hm/a"),
    ],
    ["posts", web("patreon.com/c/lark"), web("patreon.com/lark/posts")],
    ["tumblr", web("lark.tumblr.com"), web("tumblr.com/lark")],
    ["tumblr, the other way", web("tumblr.com/lark"), web("lark.tumblr.com")],
    ["medium", web("jordan.medium.com"), web("medium.com/@jordan")],
    ["youtube", web("youtube.com/@lark"), web("youtube.com/lark")],
    [
      "a newsletter",
      web("lark.substack.com"),
      web("open.substack.com/pub/lark"),
    ],
    [
      "a newsletter that an account links to",
      web("lark.substack.com"),
      {
        profile: {
          network: "forum",
          account: "jordansample",
          url: "https://open.substack.com/pub/lark",
        },
      },
    ],
    ["a channel's preview", web("t.me/s/lark/12"), web("t.me/lark")],
    [
      "a language",
      web("patreon.com/en-US/c/lark/posts"),
      web("patreon.com/lark"),
    ],
    ["for phones", web("one.example/@one"), web("m.one.example/@one")],
    [
      "a member, as the server says it",
      web("one.example/@one"),
      web("one.example/users/one"),
    ],
    [
      "two steps at once",
      web("bsky.app/profile/lark.tumblr.com"),
      web("tumblr.com/lark"),
    ],
    ["substack", web("jordan.substack.com"), web("substack.com/@jordan")],
    ["reddit", web("reddit.com/u/jordan"), web("reddit.com/user/Jordan")],
    [
      "an account named after their site",
      web("one.example"),
      web("bsky.app/profile/one.example"),
    ],
    [
      "the account of a page",
      web("github.com/jordansample"),
      onGithub("JordanSample"),
    ],
    [
      "the page of an account",
      onGithub("JordanSample"),
      web("github.com/jordansample/lark"),
    ],
    [
      "behind a language",
      web("patreon.com/lark"),
      web("patreon.com/en-US/lark"),
    ],
    ["stories", web("instagram.com/lark"), web("instagram.com/stories/lark/1")],
    [
      "tumblr's own view",
      web("tumblr.com/lark"),
      web("tumblr.com/blog/view/lark"),
    ],
    [
      "add, in capitals",
      web("snapchat.com/@lark"),
      web("snapchat.com/Add/lark"),
    ],
    [
      "a part of an account's page",
      web("instagram.com/lark"),
      {
        profile: {
          network: "forum",
          account: "lark",
          url: "https://instagram.com/lark/reels",
        },
      },
    ],
    ["a letter in code", web("lark.example/@one"), web("lark.example/@%6fne")],
    [
      "a letter in code, for who asked",
      web("instagram.com/l%61rk"),
      web("instagram.com/lark"),
    ],
    [
      "a site at GitHub",
      web("github.com/jordansample"),
      web("jordansample.github.io"),
    ],
    [
      "a site at GitLab, the other way",
      web("jordansample.gitlab.io/lark"),
      web("gitlab.com/jordansample"),
    ],
    [
      "a channel by its id",
      web("youtube.com/channel/UCaB12"),
      { profile: { network: "youtube", account: "UCaB12" } },
    ],
    [
      "an address with a tag",
      { email: "jordan@mail.example" },
      { email: "jordan+jobs@mail.example" },
    ],
    [
      "an address with a tag, for who asked",
      { email: "jordan+jobs@mail.example" },
      { email: "jordan@mail.example" },
    ],
    [
      "an address with dots, where they don't count",
      { email: "jordansample@gmail.com" },
      { email: "jordan.sample@googlemail.com" },
    ],
    [
      "capitals",
      { profile: { network: "forum", account: "JordanSample" } },
      { profile: { network: "forum", account: "@jordansample" } },
    ],
  ])("%s", async (_, before, after) => {
    await erase(await find("One", before), true)
    expect(await recordOne("New", after, board)).toEqual(ON_REQUEST)
    const { website } = after as { website?: string }
    if (!website) return
    expect(await add({ website })).toEqual({ result: "deleted-on-request" })
    const leadId = await find("Two")
    const patch = { website }
    expect(
      await call(procedures.update, { leadId, patch, expectedVersion: 1 }, on())
    ).toEqual({ result: "deleted-on-request" })
  })

  test("a site isn't theirs because their page is on it", async () => {
    await erase(await find("One", web("social.example/@one")), true)
    expect(await recordOne("Two", web("social.example/@two"))).toMatchObject({
      ok: true,
    })
    expect(await recordOne("Social", web("social.example"))).toMatchObject({
      ok: true,
    })
  })

  test.each([
    ["vimeo.com/album/111", "vimeo.com/album/222"],
    ["patreon.com/en-US/lark", "patreon.com/en-US/harbour"],
    ["instagram.com/ar/111", "instagram.com/ar/222"],
    [
      "instagram.com/stories/highlights/1",
      "instagram.com/stories/highlights/2",
    ],
    ["github.com/web/lark", "github.com/lark"],
    ["social.example/users/one", "social.example/users/two"],
    ["social.example/users/one", "social.example/@two"],
    ["social.example/users/one", "social.example"],
    ["social.example/users/jörg", "social.example/users/two"],
    ["lemmy.example/u/one@other.example", "lemmy.example/u/two"],
    ["books.example/user/show/1-one", "books.example/user/show/2-two"],
    ["books.example/user/view/id/1", "books.example/user/view/id/2"],
    ["patreon.com/fr/lark", "patreon.com/fr/harbour"],
    ["youtube.com/watch?v=1", "youtube.com/watch?v=2"],
    ["vimeo.com/manage/1", "vimeo.com/manage/2"],
    ["patreon.com/file/1", "patreon.com/file/2"],
    ["instagram.com/guide/1", "instagram.com/guide/2"],
  ])("nor is a folder of all somebody's name: %s", async (one, two) => {
    await erase(await find("One", web(one)), true)
    expect(await recordOne("Two", web(two))).toMatchObject({ ok: true })
  })

  test.each([
    ["dots count elsewhere", "jordan.s@mail.example", "jordans@mail.example"],
    ["a board's, for each", "reply+1@board.example", "reply+2@board.example"],
  ])("nor is an address that is only like it: %s", async (_, one, two) => {
    await erase(await find("One", { email: one }), true)
    expect(await recordOne("Two", { email: two })).toMatchObject({ ok: true })
  })

  test("nor does an account go with the network it is on", async () => {
    await erase(await find("Forum", web("forum.example")), true)
    const url = "https://forum.example/user?id=jordansample"
    expect(
      await recordOne("Jordan", {
        profile: { network: "forum", account: "jordansample", url },
      })
    ).toMatchObject({ ok: true })
  })

  test("of one that was joined into another", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    const patch = web("instagram.com/lark/reels")
    await call(
      procedures.update,
      { leadId: two, patch, expectedVersion: 1 },
      on()
    )
    await call(
      procedures.update,
      { leadId: one, patch: site("one"), expectedVersion: 1 },
      on()
    )
    await call(same.join, { leadId: one, otherId: two }, on())
    await erase(one, true)
    expect(await recordOne("New", web("instagram.com/lark"), board)).toEqual(
      ON_REQUEST
    )
  })

  test("a lead with such a site already can still be renamed", async () => {
    const leadId = await find("Two", web("one.example/@two"))
    await erase(await find("One", web("one.example")), true)
    const patch = { name: "Second", ...web("one.example/@two") }
    expect(
      await call(procedures.update, { leadId, patch, expectedVersion: 1 }, on())
    ).toEqual({ result: "saved", version: 2 })
  })

  test("without a request another spelling is another lead", async () => {
    await erase(await find("One", web("one.example")))
    await db.update(leadTombstones).set({ reason: "dismissed" })
    const page = web("one.example/@one")
    expect(await recordOne("New", page, board)).toMatchObject({ ok: true })
    // Nor does adding that one take the other one's tombstone away, or giving
    // it to a lead.
    expect(await add(web("one.example/@two"))).toMatchObject({
      result: "added",
    })
    const leadId = await find("Two")
    await call(
      procedures.update,
      { leadId, patch: web("one.example/@three"), expectedVersion: 1 },
      on()
    )
    expect(await recordOne("One more", web("one.example"), board)).toEqual(
      DISMISSED
    )
  })
})

describe("an item that is known, and names another site now", () => {
  const seen = (name: string) => ({ ...site(name), seenAt: JUNE(5) })

  test("one that was deleted stays away", async () => {
    const leadId = await find("Item")
    await erase(await find("Gone", site("gone")))
    expect(await recordOne("Item", seen("gone"))).toEqual(DISMISSED)
    const [row] = await db.select().from(leads).where(eq(leads.id, leadId))
    expect(row).toMatchObject({ website: null, lastSeenAt: JUNE(1) })
  })

  test("unless a lead has it again", async () => {
    await find("Item")
    await erase(await find("Gone", site("gone")))
    await add(site("gone"))
    expect(await recordOne("Item", seen("gone"))).toMatchObject({ ok: true })
  })

  test("the lead that is kept, when its double is deleted", async () => {
    const double = await find("Double", site("both"))
    const kept = await find("Item")
    await recordOne("Item", { ...site("both"), seenAt: JUNE(2) })
    await erase(double)
    expect(await recordOne("Item", seen("both"))).toMatchObject({
      ok: true,
      leadId: kept,
    })
    // Only that one: it never was anybody else's.
    await find("Other")
    expect(await recordOne("Other", seen("both"))).toEqual(DISMISSED)
  })

  test("the kept one, renamed, doesn't let the double back in", async () => {
    const double = await find("Double", site("both"))
    const kept = await find("Item")
    await recordOne("Item", { ...site("both"), seenAt: JUNE(2) })
    await db
      .update(leads)
      .set({ website: "https://both.example/" })
      .where(eq(leads.id, kept))
    await erase(double)
    const [row] = await db.select().from(leads).where(eq(leads.id, kept))
    const patch = { name: "Kept", ...site("both") }
    const expectedVersion = row?.version ?? 0
    expect(
      await call(
        procedures.update,
        { leadId: kept, patch, expectedVersion },
        on()
      )
    ).toMatchObject({ result: "saved" })
    expect(await recordOne("New", site("both"), board)).toEqual(DISMISSED)
  })

  test("a lead that only has its mail there didn't have it", async () => {
    await find("Item", { email: "hello@gone.example" })
    await erase(await find("Gone", site("gone")))
    expect(
      await recordOne("Item", { ...seen("gone"), email: "hello@gone.example" })
    ).toEqual(DISMISSED)
  })

  test("its item was deleted once, and a lead has it again", async () => {
    await erase(await find("Item", site("old")))
    expect(await recordOne("Item", seen("new"))).toEqual(DISMISSED)
    await add(site("old"))
    const leadId = await find("Item", site("old"))
    expect(await recordOne("Item", seen("new"))).toMatchObject({
      ok: true,
      leadId,
    })
  })
})

describe("without the key", () => {
  let one: LeadId
  beforeEach(async () => {
    one = await find("One", site("one"))
    key = undefined
  })

  test.each([
    ["recording", () => recordOne("Two")],
    ["adding", () => add({ name: "Two" })],
    ["deleting", () => erase(one)],
    [
      "giving a website",
      () =>
        call(
          procedures.update,
          { leadId: one, patch: site("two"), expectedVersion: 1 },
          on()
        ),
    ],
  ])("%s throws, and the log says why", async (_, work) => {
    const logs = captureLogs()
    await expect(work()).rejects.toThrow("LEAD_HASH_KEY is not set")
    logs.expectLogged("leads.hash-key.missing", { level: "error" })
    expect(await db.$count(leads)).toBe(1)
  })

  test("everything else goes on", async () => {
    await call(
      procedures.update,
      { leadId: one, patch: { name: "Mine" }, expectedVersion: 1 },
      on()
    )
    expect(
      await addLeadEvent(db, {
        leadId: one,
        type: "inbox.reply",
        key: "1",
        at: JUNE(2),
        title: "They replied",
      })
    ).toMatchObject({ ok: true })
  })
})
