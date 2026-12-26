import { and, desc, eq, lt, or } from "void/db"
import type { Id } from "#/lib/ids.ts"
import { type Page, PageInput, toPage } from "#/lib/page.ts"
import { timedQuery } from "#/modules/foundation"
import type { LeadKind } from "../contract.ts"
import type { Queries } from "../db.ts"
import {
  leads,
  leadSightings,
  type LeadId,
  type LeadStatus,
} from "../schema.ts"
import type { SightingFields } from "./sighting.ts"

export type Lead = {
  leadId: LeadId
  kind: LeadKind
  name: string
  website: string | null
  /** A slug, from the source. */
  category: string | null
  /** ISO 3166-1 alpha-2, in capitals. */
  country: string | null
  status: LeadStatus
  contactedAt: Date | null
  lastSeenAt: Date
  createdAt: Date
  version: number
}

export async function readLead(
  db: Queries,
  leadId: LeadId
): Promise<{ ok: true; lead: Lead } | { ok: false; reason: "NOT_FOUND" }> {
  const [row] = await timedQuery("leads.read", () =>
    db.select().from(leads).where(eq(leads.id, leadId))
  )
  if (!row) return { ok: false, reason: "NOT_FOUND" }
  return { ok: true, lead: toLead(row) }
}

/** What other modules get to know of a row. */
export function toLead(row: typeof leads.$inferSelect): Lead {
  const { id, contactedBy: _, changedAt: __, ...lead } = row
  return { leadId: id, ...lead }
}

export type StoredSighting = SightingFields & {
  sightingId: Id<"Sighting">
  sourceId: string
  createdAt: Date
}

/** Newest first. Of a lead that is gone: an empty page. */
export async function readSightings(
  db: Queries,
  leadId: LeadId,
  page: { cursor?: string | undefined; limit?: number }
): Promise<Page<StoredSighting>> {
  const { cursor, limit } = PageInput.parse(page)
  const rows = await timedQuery("leads.read-sightings", () =>
    db
      .select()
      .from(leadSightings)
      .where(
        and(
          eq(leadSightings.leadId, leadId),
          cursor &&
            or(
              lt(leadSightings.createdAt, cursor.createdAt),
              and(
                eq(leadSightings.createdAt, cursor.createdAt),
                lt(leadSightings.id, cursor.id)
              )
            )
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
