// Who leaves by itself, and when (SPEC-leads, "The three months, and
// deleting").
import { and, eq, exists, inArray, isNull, lt, sql } from "void/db"
import type { Queries } from "../db.ts"
import { leadNotes, leads } from "../schema.ts"

const DAY_MS = 24 * 60 * 60 * 1000
const KEPT_DAYS = 90
const SAID_DAYS = 7

export const daysBefore = (now: Date, days: number) =>
  new Date(now.getTime() - days * DAY_MS)

/** The days count from here. */
const lastSign = sql`greatest(${leads.lastSeenAt}, ${leads.takenApartAt})`
const isOlderThan = (now: Date, days: number) =>
  lt(lastSign, daysBefore(now, days).toISOString())

/** But for a note, which has to be asked once the lead is locked. */
export const isForgettable = (now: Date) =>
  and(
    inArray(leads.status, ["new", "dismissed"]),
    isNull(leads.contactedAt),
    isNull(leads.mergedIntoId),
    isOlderThan(now, KEPT_DAYS)
  )

/** Of a new one in its last days, or null. */
export function leavesAt(db: Pick<Queries, "select">, now: Date) {
  const note = db
    .select({ id: leadNotes.id })
    .from(leadNotes)
    .where(and(eq(leadNotes.leadId, leads.id), isNull(leadNotes.removedAt)))
  const isLeaving = and(
    eq(leads.status, "new"),
    isNull(leads.contactedAt),
    isOlderThan(now, KEPT_DAYS - SAID_DAYS),
    sql`not ${exists(note)}`
  )
  // In hours: a day isn't always 24 of them.
  return sql<Date | null>`case when ${isLeaving} then ${lastSign} + ${KEPT_DAYS * 24} * interval '1 hour' end`.mapWith(
    leads.lastSeenAt
  )
}
