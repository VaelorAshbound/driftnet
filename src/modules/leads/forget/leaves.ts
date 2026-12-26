// Who leaves by itself, and when (SPEC-leads, "The two months, and
// deleting").
import { and, eq, exists, isNull, lt, or, type SQL, sql } from "void/db"
import type { Queries } from "../db.ts"
import { leadNotes, leads } from "../schema.ts"

const DAY_MS = 24 * 60 * 60 * 1000
const KEPT_DAYS = 60
/** Only a wrong tap needs them. */
const DISMISSED_DAYS = 30
const SAID_DAYS = 7

export const daysBefore = (now: Date, days: number) =>
  new Date(now.getTime() - days * DAY_MS)

/** The days of a new one count from here. Also from when it became new again,
 *  or who is brought back could go the same night. */
const lastSign = sql`greatest(${leads.lastSeenAt}, ${leads.statusAt}, ${leads.takenApartAt})`
/** And those of a dismissed one, whether its source still has it or not. Who
 *  was dismissed before we kept the day has none. */
const lastDismissed = sql`greatest(coalesce(${leads.statusAt}, ${leads.lastSeenAt}), ${leads.takenApartAt})`
const isBefore = (sign: SQL, now: Date, days: number) =>
  lt(sign, daysBefore(now, days).toISOString())

/** But for a note, which has to be asked once the lead is locked. */
export const isForgettable = (now: Date) =>
  and(
    or(
      and(eq(leads.status, "new"), isBefore(lastSign, now, KEPT_DAYS)),
      and(
        eq(leads.status, "dismissed"),
        isBefore(lastDismissed, now, DISMISSED_DAYS)
      )
    ),
    isNull(leads.contactedAt),
    isNull(leads.mergedIntoId)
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
    isBefore(lastSign, now, KEPT_DAYS - SAID_DAYS),
    sql`not ${exists(note)}`
  )
  // In hours: a day isn't always 24 of them.
  return sql<Date | null>`case when ${isLeaving} then ${lastSign} + ${KEPT_DAYS * 24} * interval '1 hour' end`.mapWith(
    leads.lastSeenAt
  )
}
