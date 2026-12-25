import { and, count, desc, eq, exists, ilike, or, sql } from "void/db"
import { unionAll } from "void/schema-pg"
import { type Page, type PageStart, toPage } from "#/lib/page.ts"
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

type Statuses = readonly [LeadStatus, LeadStatus?]
const STATUSES: Record<LeadView, Statuses> = {
  new: ["new"],
  saved: ["saved"],
  "in-contact": ["contacted", "talking"],
  closed: ["won", "lost"],
  dismissed: ["dismissed"],
}

type Deps = { db: Pick<Queries, "select">; sources: readonly Source[] }

/** The words as they are: % and _ mean something else in a pattern. */
const patternOf = (words: string) =>
  `%${words.replace(/[\\%_]/g, String.raw`\$&`)}%`

const having = (words: string) =>
  or(
    ilike(leads.name, patternOf(words)),
    ilike(leads.website, patternOf(asInLinks(words)))
  )

/** A link has "müller.example" as "xn--mller-kva.example". */
function asInLinks(words: string): string {
  if (!/[^\p{ASCII}]/u.test(words)) return words
  const link = URL.parse(`https://${words}`)?.href
  return link ? link.replace(/^https:\/\//, "").replace(/\/$/, "") : words
}

/** As a pair, so that the index starts there and doesn't read what is before. */
const isAfter = ({ createdAt, id }: PageStart) =>
  sql`(${leads.createdAt}, ${leads.id}) < (${sql.param(createdAt, leads.createdAt)}, ${id}::uuid)`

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
  // Each status by itself: only so does the index have the order.
  const pageOf = (status: LeadStatus) =>
    db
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
          eq(leads.status, status),
          search ? having(search) : undefined,
          seenBy || undefined,
          cursor && isAfter(cursor)
        )
      )
      .orderBy(desc(leads.createdAt), desc(leads.id))
      .limit(limit + 1)
  // The page first, so that only its rows look for their newest sighting.
  const [status, other] = STATUSES[view]
  const page = other
    ? unionAll(pageOf(status), pageOf(other))
        .orderBy(desc(leads.createdAt), desc(leads.id))
        .limit(limit + 1)
        .as("page")
    : pageOf(status).as("page")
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
