import { and, desc, eq, or } from "void/db"
import { type Page, type PageAsked, PageInput, toPage } from "#/lib/page.ts"
import { timedQuery } from "#/modules/foundation"
import type { Lead, LeadId, StoredSighting } from "../contract.ts"
import type { Queries } from "../db.ts"
import { stayedOf } from "../lock.ts"
import { isAfter } from "../newest.ts"
import { leads, leadSightings } from "../schema.ts"

export type LeadRead =
  | {
      ok: true
      lead: Lead
      /** Of the leads that were joined into it. */
      formerIds: LeadId[]
    }
  | { ok: false; reason: "NOT_FOUND" }

export async function readLead(db: Queries, leadId: LeadId): Promise<LeadRead> {
  const stayed = stayedOf(db, leadId)
  const rows = await timedQuery("leads.read", () =>
    db
      .select()
      .from(leads)
      .where(or(eq(leads.id, stayed), eq(leads.mergedIntoId, stayed)))
  )
  const lead = rows.find(({ mergedIntoId }) => mergedIntoId === null)
  if (!lead) return { ok: false, reason: "NOT_FOUND" }
  const formerIds = rows.filter((row) => row !== lead).map(({ id }) => id)
  return { ok: true, lead: toLead(lead), formerIds }
}

/** What other modules get to know of a row. */
export function toLead(row: typeof leads.$inferSelect): Lead {
  const {
    id,
    contactedBy: _,
    changedAt: __,
    hasNoWebsite: ___,
    mergedIntoId: ____,
    statusAt: _____,
    takenApartAt: ______,
    ...lead
  } = row
  return { leadId: id, ...lead }
}

/** Newest first. Of a lead that is gone: an empty page. */
export const readSightings = (
  db: Queries,
  leadId: LeadId,
  page: { cursor?: string | undefined; limit?: number }
): Promise<Page<StoredSighting>> =>
  sightingsPage(db, leadId, PageInput.parse(page))

export async function sightingsPage(
  db: Queries,
  leadId: LeadId,
  { cursor, limit }: PageAsked
): Promise<Page<StoredSighting>> {
  const rows = await timedQuery("leads.read-sightings", () =>
    db
      .select()
      .from(leadSightings)
      .where(
        and(
          eq(leadSightings.leadId, stayedOf(db, leadId)),
          isAfter(leadSightings, cursor)
        )
      )
      .orderBy(desc(leadSightings.createdAt), desc(leadSightings.id))
      .limit(limit + 1)
  )
  const { items, nextCursor } = toPage(rows, limit)
  return { items: items.map(toSighting), nextCursor }
}

/** What the source didn't say isn't there, as it was given. */
const toSighting = (
  row: typeof leadSightings.$inferSelect
): StoredSighting => ({
  sightingId: row.id,
  sourceId: row.sourceId,
  createdAt: row.createdAt,
  itemId: row.itemId,
  seenAt: row.lastSeenAt,
  kind: row.kind,
  name: row.name,
  ...(row.website !== null && { website: row.website }),
  ...(row.email !== null && { email: row.email }),
  ...(row.profile !== null && { profile: row.profile }),
  ...(row.country !== null && { country: row.country }),
  ...(row.category !== null && { category: row.category }),
  ...(row.title !== null && { title: row.title }),
  ...(row.text !== null && { text: row.text }),
  ...(row.url !== null && { url: row.url }),
  ...(row.postedAt !== null && { postedAt: row.postedAt }),
  facts: row.facts,
})
