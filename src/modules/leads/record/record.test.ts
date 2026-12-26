import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import {
  readLead,
  readSightings,
  recordSightings,
  SightingInput,
  type LeadId,
  type Recorded,
  type Source,
} from "#/modules/leads"
import { ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import { leadKeys, leads, leadSightings } from "../schema.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
const board: Source = { id: "sources-jobs.board", name: "A job board" }
const access = { hashKey: () => "made up", sources: [map, board] }

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})

const JUNE = new Date("2026-06-01")
const JULY = new Date("2026-07-01")

const seen = (more: object = {}) =>
  SightingInput.parse({
    itemId: "1",
    seenAt: JUNE,
    kind: "business",
    name: "Larkhaven Bakery",
    website: "https://larkhaven.example",
    facts: { type: "place" },
    ...more,
  })
const record = (source: Source, ...sightings: ReturnType<typeof seen>[]) =>
  recordSightings({ db, leads: access }, source, sightings)

async function recordOne(source: Source, more: object = {}) {
  const [answer] = await record(source, seen(more))
  if (!answer?.ok) throw new Error("it was refused")
  return answer
}
const leadOf = async (leadId: LeadId) => {
  const answer = await readLead(db, leadId)
  if (!answer.ok) throw new Error("no such lead")
  return answer.lead
}
const keysOfLead = async (leadId: LeadId) => {
  const rows = await db
    .select()
    .from(leadKeys)
    .where(eq(leadKeys.leadId, leadId))
  return rows
    .map(
      ({ type, value, isIdentity }) =>
        `${isIdentity ? "=" : "?"}${type} ${value}`
    )
    .toSorted()
}
const dismiss = (leadId: LeadId) =>
  db.update(leads).set({ status: "dismissed" }).where(eq(leads.id, leadId))

describe("a find nobody had", () => {
  test("is a new lead with one sighting", async () => {
    const answer = await recordOne(map, { country: "ca", category: "bakery" })
    expect(answer).toMatchObject({ isNewLead: true, isNewSighting: true })
    expect(await leadOf(answer.leadId)).toEqual({
      leadId: answer.leadId,
      kind: "business",
      name: "Larkhaven Bakery",
      website: "https://larkhaven.example/",
      category: "bakery",
      country: "CA",
      status: "new",
      contactedAt: null,
      lastSeenAt: JUNE,
      createdAt: expect.any(Date),
      version: 1,
    })
    expect(await keysOfLead(answer.leadId)).toEqual([
      "=domain larkhaven.example",
      "?name larkhaven bakery",
    ])
  })

  test("comes back as it was given", async () => {
    const given = seen({
      email: "owner@example.com",
      profile: { network: "hacker-news", account: "jordansample" },
      country: "CA",
      category: "bakery",
      title: "A title",
      text: "Two\nlines",
      url: "https://social.example/1",
      postedAt: new Date("2026-05-31"),
      facts: { type: "place", city: "Larkhaven" },
    })
    const [answer] = await record(map, given)
    const page = await readSightings(
      db,
      (answer as { leadId: LeadId }).leadId,
      {}
    )
    expect(page).toEqual({
      items: [
        {
          ...given,
          sightingId: expect.any(String),
          sourceId: map.id,
          createdAt: expect.any(Date),
        },
      ],
      nextCursor: null,
    })
  })

  test("a person is a person", async () => {
    const { leadId } = await recordOne(map, { kind: "person" })
    expect((await leadOf(leadId)).kind).toBe("person")
    const { items } = await readSightings(db, leadId, {})
    expect(items[0]?.kind).toBe("person")
  })

  test("what a source didn't say isn't there", async () => {
    const { leadId } = await recordOne(map, { website: undefined })
    const { items } = await readSightings(db, leadId, {})
    expect(items[0]).not.toHaveProperty("website")
    expect(items[0]).not.toHaveProperty("profile")
  })
})

describe("the same business again", () => {
  test("from another source: one lead, two sightings", async () => {
    const first = await recordOne(map, { country: "CA", category: "bakery" })
    const second = await recordOne(board, {
      itemId: "job-7",
      name: "Larkhaven",
      kind: "person",
      country: "US",
      category: "cafe",
      email: "jobs@larkhaven.example",
      seenAt: JULY,
    })
    expect(second).toEqual({
      ok: true,
      leadId: first.leadId,
      isNewLead: false,
      isNewSighting: true,
    })
    expect(await leadOf(first.leadId)).toMatchObject({
      name: "Larkhaven Bakery",
      kind: "business",
      country: "CA",
      category: "bakery",
      lastSeenAt: JULY,
      version: 1,
    })
    expect(await keysOfLead(first.leadId)).toEqual([
      "=domain larkhaven.example",
      "?email jobs@larkhaven.example",
      "?name larkhaven",
      "?name larkhaven bakery",
    ])
  })

  test("the same batch twice changes no count", async () => {
    const batch = [
      seen(),
      seen({ itemId: "2", website: "https://studio.example" }),
      seen({ itemId: "3", website: undefined }),
    ]
    const first = await record(map, ...batch)
    const again = await record(map, ...batch)
    expect(first.map((one) => one.ok && one.isNewLead)).toEqual([
      true,
      true,
      true,
    ])
    expect(again).toEqual(
      first.map((one) => ({ ...one, isNewLead: false, isNewSighting: false }))
    )
    expect(await db.$count(leads)).toBe(3)
    expect(await db.$count(leadSightings)).toBe(3)
    expect(await db.$count(leadKeys)).toBe(5)
  })

  test("a later look brings the item up to date", async () => {
    const { leadId } = await recordOne(map, { title: "Old", text: "Old" })
    await recordOne(map, { title: "New", text: undefined, seenAt: JULY })
    const { items } = await readSightings(db, leadId, {})
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ title: "New", seenAt: JULY })
    expect(items[0]).not.toHaveProperty("text")
    expect((await leadOf(leadId)).lastSeenAt).toEqual(JULY)
    const [row] = await db.select().from(leadSightings)
    expect(row?.firstSeenAt).toEqual(JUNE)
  })

  test("two sources can have one id: each has its own item", async () => {
    await recordOne(map, { title: "Map" })
    const other = await recordOne(board, {
      title: "Board",
      website: "https://studio.example",
    })
    await recordOne(map, { title: "Map, later", seenAt: JULY })
    const { items } = await readSightings(db, other.leadId, {})
    expect(items).toMatchObject([{ title: "Board", seenAt: JUNE }])
  })

  test("what is only a hint on another lead joins nobody", async () => {
    const { leadId } = await recordOne(map, { email: "x@studio.example" })
    const studio = await recordOne(board, { website: "https://studio.example" })
    expect(studio.isNewLead).toBe(true)
    expect(studio.leadId).not.toBe(leadId)
  })

  test("a job that ran late changes nothing", async () => {
    const { leadId } = await recordOne(map, { title: "New", seenAt: JULY })
    await recordOne(map, {
      title: "Old",
      website: "https://studio.example",
      seenAt: JUNE,
    })
    const { items } = await readSightings(db, leadId, {})
    expect(items[0]).toMatchObject({ title: "New", seenAt: JULY })
    expect((await leadOf(leadId)).lastSeenAt).toEqual(JULY)
    expect(await keysOfLead(leadId)).toHaveLength(2)
  })

  test("an old find of a known lead doesn't make it older", async () => {
    const { leadId } = await recordOne(map, { seenAt: JULY })
    await recordOne(board, { seenAt: JUNE })
    expect((await leadOf(leadId)).lastSeenAt).toEqual(JULY)
  })

  test("an item with another website stays with its lead", async () => {
    const { leadId } = await recordOne(map)
    const other = await recordOne(board, { website: "https://studio.example" })
    const moved = await recordOne(map, {
      website: "https://studio.example",
      seenAt: JULY,
    })
    expect(moved.leadId).toBe(leadId)
    expect(moved.leadId).not.toBe(other.leadId)
    expect(await leadOf(leadId)).toMatchObject({
      website: "https://larkhaven.example/",
      version: 1,
    })
    expect(await keysOfLead(leadId)).toEqual([
      "=domain larkhaven.example",
      "?domain studio.example",
      "?name larkhaven bakery",
    ])
  })

  test("what the lead didn't have yet is filled in, once", async () => {
    const without = { website: undefined, email: "owner@example.com" }
    const { leadId } = await recordOne(map, without)
    await recordOne(map, {
      ...without,
      website: "https://larkhaven.example",
      country: "CA",
      category: "bakery",
      seenAt: JULY,
    })
    expect(await leadOf(leadId)).toMatchObject({
      website: "https://larkhaven.example/",
      country: "CA",
      category: "bakery",
      version: 2,
    })
  })

  test("not a link that could lead anywhere", async () => {
    const profile = { network: "forum", account: "jordansample" }
    const { leadId } = await recordOne(map, { website: undefined, profile })
    const website = "https://bit.ly/abc"
    const more = await recordOne(board, { itemId: "2", profile, website })
    expect(more).toMatchObject({ leadId, isNewLead: false })
    expect(await leadOf(leadId)).toMatchObject({ website: null })
  })

  test("a lead without an identity gets the first one it shows", async () => {
    // Another lead has one: that says nothing about this one.
    await recordOne(board, { itemId: "9", website: "https://studio.example" })
    const { leadId } = await recordOne(map, { website: undefined })
    await recordOne(map, { seenAt: JULY })
    expect(await keysOfLead(leadId)).toEqual([
      "=domain larkhaven.example",
      "?name larkhaven bakery",
    ])
    expect((await recordOne(board)).leadId).toBe(leadId)
  })

  test("one that has its identity takes no second one", async () => {
    const { leadId } = await recordOne(map)
    const website = "https://moved.example"
    await recordOne(map, { website, seenAt: JULY })
    expect(await keysOfLead(leadId)).toContain("?domain moved.example")
    expect((await recordOne(board, { website })).isNewLead).toBe(true)
  })

  test("nor when another run gave it one while this one waited", async () => {
    const { leadId } = await recordOne(map, { website: undefined })
    await db.execute(`create function rival() returns trigger
      language plpgsql as $$ begin
        insert into lead_keys (type, value, is_identity, lead_id, came_with_id)
          values ('domain', 'first.example', true, new.lead_id, new.lead_id);
        return new;
      end $$`)
    await db.execute(`create trigger first before update on lead_sightings
      for each row execute function rival()`)
    await recordOne(map, { seenAt: JULY })
    expect(await keysOfLead(leadId)).toEqual([
      "=domain first.example",
      "?domain larkhaven.example",
      "?name larkhaven bakery",
    ])
  })

  test("unless another lead has it: then it is a hint", async () => {
    const { leadId } = await recordOne(map, { website: undefined })
    const holder = await recordOne(board)
    await recordOne(map, { seenAt: JULY })
    expect(await keysOfLead(leadId)).toEqual([
      "?domain larkhaven.example",
      "?name larkhaven bakery",
    ])
    expect((await recordOne(map, { itemId: "2" })).leadId).toBe(holder.leadId)
  })

  test("a lead that nothing recognises is found by its item", async () => {
    const nobody = { name: "Confidential", website: undefined }
    const { leadId } = await recordOne(board, nobody)
    const again = await recordOne(board, { ...nobody, seenAt: JULY })
    expect(again.leadId).toBe(leadId)
    expect(await keysOfLead(leadId)).toEqual([])
    expect((await leadOf(leadId)).lastSeenAt).toEqual(JULY)
  })

  test("a name alone makes a lead each time", async () => {
    const a = await recordOne(map, { website: undefined })
    const b = await recordOne(map, { website: undefined, itemId: "2" })
    expect(a.leadId).not.toBe(b.leadId)
  })
})

describe("a domain, of a website or only of a mail address", () => {
  const email = "hello@larkhaven.example"
  const wasSite = async (leadId: LeadId) => {
    const rows = await db
      .select()
      .from(leadKeys)
      .where(eq(leadKeys.leadId, leadId))
    return rows.find(({ type }) => type === "domain")?.wasSite
  }

  test("the site of a new one", async () => {
    const { leadId } = await recordOne(map)
    expect(await wasSite(leadId)).toBe(true)
  })

  test("only their mail's, until a source says that it is their site", async () => {
    const { leadId } = await recordOne(map, { website: undefined, email })
    expect(await wasSite(leadId)).toBe(false)
    // Seen again, it says no more than the first time.
    await recordOne(map, {
      website: undefined,
      email,
      seenAt: new Date("2026-06-20"),
    })
    expect(await wasSite(leadId)).toBe(false)
    await recordOne(map, { email, seenAt: JULY })
    expect(await wasSite(leadId)).toBe(true)
    // It says so no longer: it was.
    await recordOne(map, {
      website: undefined,
      email,
      seenAt: new Date("2026-08-01"),
    })
    expect(await wasSite(leadId)).toBe(true)
  })

  test("or the owner does, and then takes it away", async () => {
    const { leadId } = await recordOne(map, { website: undefined, email })
    const change = (website: string | null, expectedVersion: number) =>
      call(
        leadsRouter(access).lead.update,
        { leadId, patch: { website }, expectedVersion },
        { context: ownersCall({ db }) }
      )
    await change("larkhaven.example", 1)
    expect(await wasSite(leadId)).toBe(true)
    await change(null, 2)
    expect(await wasSite(leadId)).toBe(true)
  })
})

describe("refused", () => {
  test("a dismissed lead isn't seen again, the others are saved", async () => {
    const { leadId } = await recordOne(map)
    await dismiss(leadId)
    const answers = await record(
      map,
      seen({ seenAt: JULY, title: "New" }),
      seen({ itemId: "2", seenAt: JULY }),
      seen({ itemId: "3", website: "https://studio.example" })
    )
    const no: Recorded = { ok: false, reason: "DISMISSED" }
    expect(answers).toEqual([no, no, expect.objectContaining({ ok: true })])
    expect(await leadOf(leadId)).toMatchObject({ lastSeenAt: JUNE })
    const { items } = await readSightings(db, leadId, {})
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ seenAt: JUNE })
  })

  test("more than 100 at once, and nothing is saved", async () => {
    const many = Array.from({ length: 101 }, (_, i) => seen({ itemId: `${i}` }))
    expect(await record(map, ...many.slice(0, 100))).toHaveLength(100)
    await db.delete(leads)
    await expect(record(map, ...many)).rejects.toThrow("at most 100")
    expect(await db.$count(leads)).toBe(0)
  })

  test("a source that isn't on the list", async () => {
    const stranger: Source = { id: "radar.unknown", name: "Unknown" }
    await expect(record(stranger, seen())).rejects.toThrow("radar.unknown")
  })
})

// The races themselves are in test/db/leads.test.ts. Here the database only
// says what it says to who comes second: your row isn't in.
describe("somebody else was first", () => {
  const comeSecond = async (table: string, times: number) => {
    await db.execute("create sequence came")
    await db.execute(`create function come_second() returns trigger
      language plpgsql as $$ begin
        if nextval('came') <= ${times} then return null; end if;
        return new;
      end $$`)
    await db.execute(`create trigger late before insert on ${table}
      for each row execute function come_second()`)
  }

  test.each(["lead_keys", "lead_sightings"])(
    "in %s: it starts over, and leaves nothing of the first try",
    async (table) => {
      await comeSecond(table, 1)
      const answer = await recordOne(map)
      expect(answer.isNewLead).toBe(true)
      expect(await db.$count(leads)).toBe(1)
      expect(await db.$count(leadSightings)).toBe(1)
      expect(await keysOfLead(answer.leadId)).toEqual([
        "=domain larkhaven.example",
        "?name larkhaven bakery",
      ])
    }
  )

  test("each time: it stops, and says so", async () => {
    await comeSecond("lead_sightings", 1000)
    await expect(recordOne(map)).rejects.toThrow("each time")
    expect(await db.$count(leads)).toBe(0)
  })
})

describe("logged", () => {
  test("which source, and how many, and nothing about anybody", async () => {
    const { leadId } = await recordOne(map)
    await dismiss(leadId)
    const logs = captureLogs()
    const marked = {
      itemId: "Marked-item",
      name: "Marked name",
      website: "https://marked.example",
      email: "marked@example.com",
      title: "Marked title",
      text: "Marked text",
      profile: { network: "bluesky", account: "marked" },
    }
    await record(
      map,
      seen(marked),
      seen(),
      seen({ ...marked, itemId: "Marked-2" })
    )
    await record(map, seen(marked))
    logs.expectLogged("leads.sightings.recorded", {
      level: "info",
      source: map.id,
      given: 3,
      newLeads: 1,
      newSightings: 2,
      refused: 1,
      notSaved: 0,
    })
    logs.expectLogged("leads.sightings.recorded", {
      given: 1,
      newLeads: 0,
      newSightings: 0,
      refused: 0,
    })
    expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
  })

  test("a database that fails: it throws, those before are saved and counted", async () => {
    const logs = captureLogs()
    // Postgres refuses the second: no year has six digits there.
    const bad = { ...seen({ itemId: "2" }), postedAt: new Date(8.64e15) }
    await expect(
      record(map, seen(), bad, seen({ itemId: "3" }))
    ).rejects.toThrow("leads.record")
    expect(await db.$count(leadSightings)).toBe(1)
    logs.expectLogged("leads.sightings.recorded", {
      level: "warn",
      given: 3,
      newSightings: 1,
      notSaved: 2,
    })
  })
})
