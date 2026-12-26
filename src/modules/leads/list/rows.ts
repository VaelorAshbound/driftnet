// A lead as a list shows it, and as a question shows the other one.
import { and, desc, eq, exists, inArray, isNull, type SQL, sql } from "void/db"
import { timedQuery } from "#/modules/foundation"
import type { LeadId, LeadRow, SharedWith } from "../contract.ts"
import type { Queries } from "../db.ts"
import { leavesAt } from "../forget/leaves.ts"
import { cut, nameOf, type Source } from "../record/sighting.ts"
import { askedOf, type Question } from "../same/questions.ts"
import { leads, leadSightings } from "../schema.ts"

type Reads = Pick<Queries, "select">
export type RowDeps = { db: Reads; sources: readonly Source[] }

export const newestLeads = (db: Reads, where: SQL | undefined, limit: number) =>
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
      leavesAt: leavesAt(db, new Date()).as("leaves_at"),
    })
    .from(leads)
    .where(and(isNull(leads.mergedIntoId), where))
    .orderBy(desc(leads.createdAt), desc(leads.id))
    .limit(limit)

const asPage = (query: ReturnType<typeof newestLeads>) => query.as("page")

/** With what is beside each: only these leads look for it. Newest first. */
export async function readRows(
  { db, sources }: RowDeps,
  /** In the log. */
  name: string,
  page: ReturnType<typeof asPage>
): Promise<LeadRow[]> {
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
  const rows = await timedQuery(name, () =>
    db
      .select({
        lead: page._.selectedFields,
        newest: { sourceId: newest.sourceId, line: newest.line },
        hasQuestion: sql<boolean>`${exists(askedOf(db, page.leadId))}`,
      })
      .from(page)
      .leftJoinLateral(newest, sql`true`)
      .orderBy(desc(page.createdAt), desc(page.leadId))
  )
  return rows.map(({ lead, newest: sighting, hasQuestion }) => ({
    ...lead,
    newest: {
      sourceName: nameOf(sources, sighting?.sourceId),
      line: oneLine(sighting?.line),
    },
    hasQuestion,
  }))
}

const readRowsOf = (deps: RowDeps, ids: readonly LeadId[]) =>
  readRows(
    deps,
    "leads.read-rows",
    asPage(newestLeads(deps.db, inArray(leads.id, [...ids]), ids.length))
  )

/** Other leads, with what they share, as a list shows them. */
export async function withRows(
  deps: RowDeps,
  found: readonly Question[]
): Promise<SharedWith[]> {
  if (found.length === 0) return []
  const others = await readRowsOf(
    deps,
    found.map(({ otherId }) => otherId)
  )
  return found.flatMap(({ otherId, because }) => {
    const other = others.find((row) => row.leadId === otherId)
    // Deleted between the two reads.
    return other ? [{ other, because }] : []
  })
}

const oneLine = (text: string | null | undefined) =>
  cut(text?.replace(/\s+/g, " ").trim() ?? "", 200) || null
