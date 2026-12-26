import { and, count, desc, eq, exists, ilike, isNull, or } from "void/db"
import { unionAll } from "void/schema-pg"
import { type Page, toPage } from "#/lib/page.ts"
import { timedQuery } from "#/modules/foundation"
import type {
  LeadListInput,
  LeadOverview,
  LeadRow,
  LeadStatus,
  LeadView,
} from "../contract.ts"
import { isAfter } from "../newest.ts"
import { leads, leadSightings } from "../schema.ts"
import { newestLeads, readRows, type RowDeps } from "./rows.ts"

type Statuses = readonly [LeadStatus, LeadStatus?]
const STATUSES: Record<LeadView, Statuses> = {
  new: ["new"],
  saved: ["saved"],
  "in-contact": ["contacted", "talking"],
  closed: ["won", "lost"],
  dismissed: ["dismissed"],
}

/** The words as they are: % and _ mean something else in a pattern. */
const patternOf = (words: string) =>
  `%${words.replace(/[\\%_]/g, String.raw`\$&`)}%`

const having = (words: string) =>
  or(
    ilike(leads.name, patternOf(words)),
    ilike(leads.website, patternOf(asInLinks(words)))
  )

/** Without http(s), and "müller.example" as "xn--mller-kva.example". */
function asInLinks(words: string): string {
  const typed = words.replace(/^https?:\/\//i, "")
  if (!/[^\p{ASCII}]/u.test(typed)) return typed
  const link = URL.parse(`https://${typed}`)?.href
  return link ? link.replace(/^https:\/\//, "").replace(/\/$/, "") : typed
}

/** Newest first. */
export async function listLeads(
  { db, sources }: RowDeps,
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
    newestLeads(
      db,
      and(
        eq(leads.status, status),
        search ? having(search) : undefined,
        seenBy || undefined,
        isAfter(leads, cursor)
      ),
      limit + 1
    )
  const [status, other] = STATUSES[view]
  const page = other
    ? unionAll(pageOf(status), pageOf(other))
        .orderBy(desc(leads.createdAt), desc(leads.id))
        .limit(limit + 1)
        .as("page")
    : pageOf(status).as("page")
  const rows = await readRows({ db, sources }, "leads.list", page)
  const { items, nextCursor } = toPage(
    rows.map((row) => ({ id: row.leadId, createdAt: row.createdAt, row })),
    limit
  )
  return { items: items.map(({ row }) => row), nextCursor }
}

export async function readOverview({
  db,
  sources,
}: RowDeps): Promise<LeadOverview> {
  const rows = await timedQuery("leads.count", () =>
    db
      .select({ status: leads.status, leads: count() })
      .from(leads)
      .where(isNull(leads.mergedIntoId))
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
