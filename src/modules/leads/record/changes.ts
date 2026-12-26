// How later modules hear of leads (SPEC-leads L1, `readLeadChanges`): `leads`
// may not call them, so they ask what is new since they last asked.
import { and, asc, isNull, sql } from "void/db"
import { PageInput, type PageStart, toCursor } from "#/lib/page.ts"
import { log, timedQuery } from "#/modules/foundation"
import type { Lead } from "../contract.ts"
import type { Queries } from "../db.ts"
import { leads } from "../schema.ts"
import { toLead } from "./read.ts"

/** As a pair, so that the index starts there and doesn't read what is before. */
const isAfter = ({ createdAt, id }: PageStart) =>
  sql`(${leads.changedAt}, ${leads.id}) > (${sql.param(createdAt, leads.changedAt)}, ${id}::uuid)`

const isSettled = sql`${leads.changedAt} < now() - interval '1 minute'`

/** Oldest change first; null starts at the beginning. Keep the cursor it
 *  gives, also when nothing came. A lead comes again after each change, so
 *  what is done with it must be safe to repeat. */
export async function readLeadChanges(
  db: Queries,
  from: { cursor: string | null; limit?: number }
): Promise<{ leads: Lead[]; cursor: string | null }> {
  const { cursor: after, limit } = PageInput.parse({
    ...from,
    cursor: from.cursor ?? undefined,
  })
  const rows = await timedQuery("leads.read-changes", () =>
    db
      .select()
      .from(leads)
      .where(
        and(isNull(leads.mergedIntoId), isSettled, after && isAfter(after))
      )
      .orderBy(asc(leads.changedAt), asc(leads.id))
      .limit(limit)
  )
  const last = rows.at(-1)
  log.info("leads.changes.read", {
    leads: rows.length,
    // Of the last one it got: how far it is from now.
    behindSeconds: last
      ? Math.round((Date.now() - last.changedAt.getTime()) / 1000)
      : 0,
  })
  return {
    leads: rows.map(toLead),
    cursor: last
      ? toCursor({ createdAt: last.changedAt, id: last.id })
      : from.cursor,
  }
}
