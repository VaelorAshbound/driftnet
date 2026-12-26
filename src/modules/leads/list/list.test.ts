import type { InferContractRouterInputs } from "@orpc/contract"
import { call, ORPCError } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { toCursor } from "#/lib/page.ts"
import { recordSightings, SightingInput, type Source } from "#/modules/leads"
import { callOf, ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { plansOf } from "../../../../test/support/explain.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import type {
  LeadId,
  leadsContract,
  LeadStatus,
  LeadView,
} from "../contract.ts"
import { leads, leadSightings } from "../schema.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
const board: Source = { id: "sources-jobs.board", name: "The board" }
const access = { hashKey: () => "made up", sources: [map, board] }
const { lead: procedures } = leadsRouter(access)

const JUNE = new Date("2026-06-01")

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})
const context = () => ownersCall({ db })
type ListInput = InferContractRouterInputs<typeof leadsContract>["lead"]["list"]
const list = (input: Partial<ListInput> & { view?: LeadView } = {}) =>
  call(procedures.list, { view: "new", ...input }, { context: context() })
const overview = () =>
  call(procedures.overview, undefined, { context: context() })
const names = (page: Awaited<ReturnType<typeof list>>) =>
  page.items.map(({ name }) => name)

async function find(
  name: string,
  { source = map, ...more }: { source?: Source; [field: string]: unknown } = {}
): Promise<LeadId> {
  const [answer] = await recordSightings({ db, leads: access }, source, [
    SightingInput.parse({
      itemId: name,
      seenAt: JUNE,
      kind: "business",
      name,
      facts: { type: "place" },
      ...more,
    }),
  ])
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}
const set = (leadId: LeadId, row: Partial<typeof leads.$inferInsert>) =>
  db.update(leads).set(row).where(eq(leads.id, leadId))

describe("lead.list", () => {
  test("a row, and nothing more than it shows", async () => {
    const website = "https://larkhaven.example/"
    const leadId = await find("Larkhaven", { website, title: "Fresh bread" })
    expect(await list()).toEqual({
      items: [
        {
          leadId,
          kind: "business",
          name: "Larkhaven",
          website,
          status: "new",
          lastSeenAt: JUNE,
          createdAt: expect.any(Date),
          version: 1,
          newest: { sourceName: "The map", line: "Fresh bread" },
          hasQuestion: false,
          // Day 90 is long gone: the next night takes it.
          leavesAt: new Date("2026-08-30"),
        },
      ],
      nextCursor: null,
    })
  })

  test.each<[LeadView, LeadStatus[]]>([
    ["new", ["new"]],
    ["saved", ["saved"]],
    ["in-contact", ["talking", "contacted"]],
    ["closed", ["lost", "won"]],
    ["dismissed", ["dismissed"]],
  ])("the view %s has %s, newest first", async (view, expected) => {
    const all = [
      "new",
      "saved",
      "contacted",
      "talking",
      "won",
      "lost",
      "dismissed",
    ] as const
    for (const [day, status] of all.entries())
      await set(await find(status), { status, createdAt: new Date(day + 1) })
    expect(names(await list({ view }))).toEqual(expected)
  })

  test.each<[LeadView, LeadStatus, LeadStatus]>([
    ["new", "new", "new"],
    ["closed", "won", "lost"],
  ])(
    "%s in pages: none is lost or comes twice while new ones arrive",
    async (view, one, other) => {
      for (const [i, name] of ["a", "b", "c", "d", "e"].entries())
        await set(await find(name), {
          status: i % 2 === 0 ? one : other,
          // Of one moment: the id decides.
          createdAt: JUNE,
        })
      const next = (page?: Awaited<ReturnType<typeof list>>) =>
        list({ view, limit: 2, cursor: page?.nextCursor ?? undefined })
      const first = await next()
      await set(await find("f"), { status: one })
      const second = await next(first)
      const third = await next(second)
      expect([first, second, third].flatMap(names)).toEqual([
        "e",
        "d",
        "c",
        "b",
        "a",
      ])
      expect(third.nextCursor).toBeNull()
    }
  )

  test("the newest sighting speaks, in one line of 200", async () => {
    const website = "https://larkhaven.example"
    await find("Larkhaven", { website, title: "Old" })
    const newest = async () => (await list()).items[0]?.newest
    await find("2", { source: board, website, text: "\n Two\n\n lines " })
    expect(await newest()).toEqual({
      sourceName: "The board",
      line: "Two lines",
    })
    await find("3", { source: board, website, text: "👍".repeat(300) })
    expect((await newest())?.line).toBe("👍".repeat(100))
    await find("both", { source: board, website, title: "Title", text: "Text" })
    expect((await newest())?.line).toBe("Title")
    await find("4", { source: board, website })
    expect((await newest())?.line).toBeNull()
  })

  test("a source that is no longer there has a name, too", async () => {
    await find("a")
    await db.update(leadSightings).set({ sourceId: "sources-jobs.gone" })
    expect((await list()).items[0]?.newest.sourceName).toBe("An earlier source")
  })

  describe("search", () => {
    beforeEach(async () => {
      await find("Larkhaven Bakery", { website: "https://bread.example" })
      await find("100% Wool", { website: "https://wool.example" })
      await find("Back\\slash")
      await find("Mu\u0308ller_Söhne", { website: "https://müller.example" })
    })
    test.each([
      ["part of a name, in any case", "HAVEN b", ["Larkhaven Bakery"]],
      ["part of a website", "wool.ex", ["100% Wool"]],
      ["letters that aren't English", "müller", ["Müller_Söhne"]],
      [
        "the same letters, written in two parts",
        "mu\u0308ller",
        ["Müller_Söhne"],
      ],
      ["a sign that means anything to Postgres", "%", ["100% Wool"]],
      ["the other one", "_", ["Müller_Söhne"]],
      ["the one before them", "\\", ["Back\\slash"]],
      ["a website's letters", "müller.ex", ["Müller_Söhne"]],
      [
        "the whole address, pasted",
        "https://müller.example/",
        ["Müller_Söhne"],
      ],
      ["pasted from a table", "100%\twool\n", ["100% Wool"]],
      ["spaces around it", "  wool ", ["100% Wool"]],
      [
        "only spaces: everything",
        "  ",
        ["Müller_Söhne", "Back\\slash", "100% Wool", "Larkhaven Bakery"],
      ],
      ["nothing like it", "zebra", []],
    ])("%s", async (_, search, expected) => {
      expect(names(await list({ search }))).toEqual(expected)
    })
    test("stays inside the view", async () => {
      expect(names(await list({ view: "saved", search: "wool" }))).toEqual([])
    })
  })

  test("of one source: also when a later one saw it, too", async () => {
    const website = "https://larkhaven.example"
    await find("both", { website })
    await find("again", { source: board, website })
    await find("only the board", { source: board })
    expect(names(await list({ sourceId: map.id }))).toEqual(["both"])
    expect(names(await list({ sourceId: board.id }))).toEqual([
      "only the board",
      "both",
    ])
    expect(names(await list({ sourceId: "radar.made_up" }))).toEqual([])
  })

  test.each([
    ["a view that isn't one", { view: "all" as LeadView }],
    ["a search over 100", { search: "a".repeat(101) }],
    ["a search Postgres can't read", { search: "a\0" }],
    ["half a character", { search: "👍".slice(0, 1) }],
    ["a source that isn't one", { sourceId: "'; --" }],
    ["a page that isn't one", { cursor: "made up" }],
  ])("refuses %s", async (_, input) => {
    await expect(list(input)).rejects.toThrow(ORPCError)
  })

  test.each<[LeadView, number]>([
    ["new", 1],
    ["in-contact", 2],
    ["closed", 2],
  ])(
    "the index has the order of %s: nothing is sorted",
    async (view, scans) => {
      const cursor = toCursor({ createdAt: JUNE, id: await find("a") })
      const plans = await plansOf(db, async () => {
        await list({ view })
        await list({ view, cursor })
      })
      expect(plans).toHaveLength(2)
      for (const plan of plans) {
        const leadsRead = plan.split("Backward using leads_in_view").length - 1
        expect(leadsRead).toBe(scans)
        expect(plan).toContain("lead_sightings_newest")
        // Two are merged by a "Sort Key"; a step that sorts is another thing.
        expect(plan).not.toMatch(/-> +(Incremental )?Sort /)
      }
      // The second page starts at its place.
      expect(plans[1]).toMatch(/Index Cond:.*ROW\(created_at, id\) </)
    }
  )
})

describe("lead.overview", () => {
  test("nobody yet: every view with a zero, every source", async () => {
    expect(await overview()).toEqual({
      counts: { new: 0, saved: 0, "in-contact": 0, closed: 0, dismissed: 0 },
      sources: [
        { sourceId: map.id, name: "The map" },
        { sourceId: board.id, name: "The board" },
      ],
    })
  })

  test("how many each view has", async () => {
    const statuses = ["new", "new", "talking", "contacted", "lost"] as const
    for (const [i, status] of statuses.entries())
      await set(await find(`${i}`), { status })
    expect((await overview()).counts).toEqual({
      new: 2,
      saved: 0,
      "in-contact": 2,
      closed: 1,
      dismissed: 0,
    })
  })
})

test("nobody but the owner", async () => {
  const stranger = { context: callOf({ db }) }
  await expect(
    call(procedures.list, { view: "new" }, stranger)
  ).rejects.toMatchObject({ code: "UNAUTHORIZED" })
  await expect(
    call(procedures.overview, undefined, stranger)
  ).rejects.toMatchObject({ code: "UNAUTHORIZED" })
})

test("no log line has anything of a lead, or of a search", async () => {
  await find("Marked name", { title: "Marked title" })
  const logs = captureLogs()
  await list({ search: "Marked" })
  await overview()
  expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
})
