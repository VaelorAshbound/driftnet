import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { createRpcHandler, type RpcContext } from "#/modules/foundation"
import {
  addLeadEvent,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { callOf, ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { plansOf } from "../../../../test/support/explain.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import type { LeadId } from "../contract.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
const board: Source = { id: "sources-jobs.board", name: "The board" }
const access = { hashKey: () => "made up", sources: [map, board] }
const router = leadsRouter(access)
const { get, sightings, timeline } = router.lead

const JUNE = new Date("2026-06-01")
const website = "https://marked.example/"

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})
const owner = () => ({ context: ownersCall({ db }) })

async function find(itemId: string, more: object = {}, source = map) {
  const [answer] = await recordSightings({ db, leads: access }, source, [
    SightingInput.parse({
      itemId,
      seenAt: JUNE,
      kind: "business",
      name: "Marked name",
      website,
      facts: { type: "place" },
      ...more,
    }),
  ])
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}
const happened = (leadId: LeadId, key: string, more: object = {}) =>
  addLeadEvent(db, {
    leadId,
    type: "outreach.sent",
    key,
    at: JUNE,
    title: `Marked line ${key}`,
    ...more,
  })

/** Every page, one after the other. */
async function all<T>(
  read: (cursor?: string) => Promise<{ items: T[]; nextCursor: string | null }>
): Promise<T[]> {
  const items: T[] = []
  let cursor: string | undefined
  for (;;) {
    const page = await read(cursor)
    items.push(...page.items)
    if (page.nextCursor === null) return items
    cursor = page.nextCursor
  }
}

describe("lead.get", () => {
  test("the lead, and what was found, with the source's name", async () => {
    const given = {
      email: "owner@example.com",
      profile: { network: "hacker-news", account: "jordansample" },
      title: "<b>Fresh</b> bread",
      text: "<script>alert(1)</script>\nTwo lines",
      url: "https://social.example/1",
      postedAt: JUNE,
      facts: { type: "place", city: "Larkhaven" },
    }
    const leadId = await find("1", given)
    expect(await call(get, { leadId }, owner())).toEqual({
      leadId,
      kind: "business",
      name: "Marked name",
      website,
      category: null,
      country: null,
      status: "new",
      contactedAt: null,
      lastSeenAt: JUNE,
      createdAt: expect.any(Date),
      version: 1,
      sightings: {
        items: [
          {
            ...given,
            sightingId: expect.any(String),
            sourceId: map.id,
            sourceName: "The map",
            createdAt: expect.any(Date),
            itemId: "1",
            seenAt: JUNE,
            kind: "business",
            name: "Marked name",
            website,
          },
        ],
        nextCursor: null,
      },
      notes: [],
      questions: [],
      joined: [],
      leavesAt: new Date("2026-08-30"),
    })
  })

  test.each([
    { type: "post" },
    { type: "job", pay: "$50", work: "contract", isRemote: true },
    { type: "launch", tagline: "Bread" },
    { type: "by-hand" },
  ])("what a $type says comes whole", async (facts) => {
    const leadId = await find("1", { facts })
    const lead = await call(get, { leadId }, owner())
    expect(lead.sightings.items[0]?.facts).toEqual(facts)
  })
})

test("lead.sightings goes on where the page ends, each once", async () => {
  const leadId = await find("0")
  await find("of another lead", { website: "https://other.example" })
  for (let i = 1; i < 27; i += 1) await find(`${i}`, {}, board)
  const first = await call(get, { leadId }, owner())
  expect(first.sightings.items).toHaveLength(25)
  const rest = await all((cursor) =>
    call(
      sightings,
      { leadId, limit: 1, cursor: cursor ?? first.sightings.nextCursor ?? "" },
      owner()
    )
  )
  expect(rest.map((one) => [one.itemId, one.sourceName])).toEqual([
    ["1", "The board"],
    ["0", "The map"],
  ])
})

describe("lead.timeline", () => {
  test("newest first, in pages, each once", async () => {
    const leadId = await find("1")
    const other = await find("2", { website: "https://other.example" })
    for (const key of ["a", "b", "c", "d", "e"]) await happened(leadId, key)
    await happened(other, "x")
    const lines = await all((cursor) =>
      call(timeline, { leadId, limit: 2, ...(cursor && { cursor }) }, owner())
    )
    expect(lines.map(({ title }) => title.at(-1))).toEqual([
      "e",
      "d",
      "c",
      "b",
      "a",
    ])
  })

  test("a line, whole", async () => {
    const leadId = await find("1")
    await happened(leadId, "a", { detail: "To them", url: "/inbox" })
    const { items } = await call(timeline, { leadId }, owner())
    expect(items).toEqual([
      {
        eventId: expect.any(String),
        type: "outreach.sent",
        at: JUNE,
        createdAt: expect.any(Date),
        title: "Marked line a",
        detail: "To them",
        url: "/inbox",
      },
    ])
  })

  test("comes from its index, without sorting", async () => {
    const leadId = await find("1")
    const plans = await plansOf(db, () => call(timeline, { leadId }, owner()))
    const plan = plans.find((one) => one.includes("lead_events"))
    expect(plan).toContain("Backward using lead_events_newest")
    expect(plan).not.toContain("Sort")
  })
})

type Ask = (leadId: LeadId, context: RpcContext) => Promise<unknown>
describe.each<[string, Ask]>([
  ["get", (leadId, context) => call(get, { leadId }, { context })],
  ["sightings", (leadId, context) => call(sightings, { leadId }, { context })],
  ["timeline", (leadId, context) => call(timeline, { leadId }, { context })],
])("lead.%s", (name, askFor) => {
  test("a lead that is gone", async () => {
    await expect(
      askFor(newId<"Lead">(), ownersCall({ db }))
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
  })

  test("nobody but the owner", async () => {
    const leadId = await find("1")
    await expect(askFor(leadId, callOf({ db }))).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    })
  })

  test("logged with its name, and nothing of the lead", async () => {
    const leadId = await find("1", { text: "Marked text" })
    await happened(leadId, "a")
    const answer = createRpcHandler({ leads: router })
    const ask = (id: string) =>
      answer(
        new Request(`https://app.example.com/api/rpc/leads/lead/${name}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ json: { leadId: id } }),
        }),
        ownersCall({ db })
      )
    const logs = captureLogs()
    expect(await (await ask(leadId))?.text()).toMatch(/marked/i)
    expect((await ask(newId()))?.status).toBe(404)
    const procedureName = `leads.lead.${name}`
    logs.expectLogged("foundation.rpc.completed", {
      procedure: procedureName,
      durationMs: expect.any(Number),
    })
    logs.expectLogged("foundation.rpc.failed", {
      procedure: procedureName,
      code: "NOT_FOUND",
      durationMs: expect.any(Number),
    })
    expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
  })
})
