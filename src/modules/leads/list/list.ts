import {
  and,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  lt,
  or,
  sql,
} from "void/db"
import { type Page, toPage } from "#/lib/page.ts"
import { timedQuery } from "#/modules/foundation"
import type {
  LeadListInput,
  LeadOverview,
  LeadRow,
  LeadStatus,
  LeadView,
} from "../contract.ts"
import type { Queries } from "../db.ts"
import { cut, type Source } from "../record/sighting.ts"
import { leads, leadSightings } from "../schema.ts"

const STATUSES: Record<LeadView, readonly LeadStatus[]> = {
  new: ["new"],
  saved: ["saved"],
  "in-contact": ["contacted", "talking"],
  closed: ["won", "lost"],
  dismissed: ["dismissed"],
}

type Deps = { db: Pick<Queries, "select">; sources: readonly Source[] }

/** The words as they are: % and _ mean something else in a pattern. */
const having = (words: string) => {
  const pattern = `%${words.replace(/[\\%_]/g, String.raw`\$&`)}%`
  return or(ilike(leads.name, pattern), ilike(leads.website, pattern))
}

/** Newest first. */
export async function listLeads(
  { db, sources }: Deps,
  { view, search, sourceId, cursor, limit }: LeadListInput
): Promise<Page<LeadRow>> {
  const seenBy =
    sourceId &&
    exists(
      db
        .select({ id: leadSightings.id })
        .from(leadSightings)
        .where(
          and(
            eq(leadSightings.leadId, leads.id),
            eq(leadSightings.sourceId, sourceId)
          )
        )
    )
  const isAfter =
    cursor &&
    or(
      lt(leads.createdAt, cursor.createdAt),
      and(eq(leads.createdAt, cursor.createdAt), lt(leads.id, cursor.id))
    )
  // The page first, so that only its rows look for their newest sighting.
  const page = db
    .select({
      leadId: leads.id,
      kind: leads.kind,
      name: leads.name,
      website: leads.website,
      status: leads.status,
      lastSeenAt: leads.lastSeenAt,
      createdAt: leads.createdAt,
      version: leads.version,
    })
    .from(leads)
    .where(
      and(
        inArray(leads.status, [...STATUSES[view]]),
        search ? having(search) : undefined,
        seenBy || undefined,
        isAfter
      )
    )
    .orderBy(desc(leads.createdAt), desc(leads.id))
    .limit(limit + 1)
    .as("page")
  const newest = db
    .select({
      sourceId: leadSightings.sourceId,
      line: sql<
        string | null
      >`left(coalesce(${leadSightings.title}, ${leadSightings.text}), 300)`.as(
        "line"
      ),
    })
    .from(leadSightings)
    .where(eq(leadSightings.leadId, page.leadId))
    .orderBy(desc(leadSightings.createdAt), desc(leadSightings.id))
    .limit(1)
    .as("newest")
  const rows = await timedQuery("leads.list", () =>
    db
      .select()
      .from(page)
      .leftJoinLateral(newest, sql`true`)
      .orderBy(desc(page.createdAt), desc(page.leadId))
  )
  const { items, nextCursor } = toPage(
    rows.map((row) => ({ ...row, ...row.page, id: row.page.leadId })),
    limit
  )
  return {
    items: items.map(({ page: lead, newest: sighting }) => ({
      ...lead,
      newest: {
        sourceName: nameOf(sources, sighting?.sourceId),
        line: oneLine(sighting?.line),
      },
    })),
    nextCursor,
  }
}

/** One that was taken out of the code still has its sightings. */
const nameOf = (sources: readonly Source[], sourceId: string | undefined) =>
  sources.find(({ id }) => id === sourceId)?.name ?? "An earlier source"

const oneLine = (text: string | null | undefined) =>
  cut(text?.replace(/\s+/g, " ").trim() ?? "", 200) || null

export async function readOverview({
  db,
  sources,
}: Deps): Promise<LeadOverview> {
  const rows = await timedQuery("leads.count", () =>
    db
      .select({ status: leads.status, leads: count() })
      .from(leads)
      .groupBy(leads.status)
  )
  const countOf = (view: LeadView) =>
    rows
      .filter(({ status }) => STATUSES[view].includes(status))
      .reduce((sum, row) => sum + row.leads, 0)
  return {
    counts: {
      new: countOf("new"),
      saved: countOf("saved"),
      "in-contact": countOf("in-contact"),
      closed: countOf("closed"),
      dismissed: countOf("dismissed"),
    },
    sources: sources.map(({ id, name }) => ({ sourceId: id, name })),
  }
}
