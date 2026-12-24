// How many mails of a kind an hour may bring (DN-19). In one statement: it
// needs no lock, and asking all at once doesn't get past it.
import { eq, sql } from "void/db"
import { timedQuery } from "../db.ts"
import { rateLimits } from "../schema.ts"
import type { AuthQueries } from "./adapter.ts"

const HOUR_MS = 60 * 60_000

/** Better Auth's own keys are an address and a path. */
type Hourly = "reset-link" | "email-change"

/** One more. The seconds to wait when that is too many, or 0. */
export async function countHourly(
  db: AuthQueries,
  key: Hourly,
  max: number
): Promise<number> {
  const now = Date.now()
  // Here the hour's end: Better Auth deletes what is over a minute old.
  const isOver = sql`${rateLimits.lastRequest} <= ${now}`
  const [row] = await timedQuery("foundation.auth.count-hourly", () =>
    db
      .insert(rateLimits)
      .values({ key, count: 1, lastRequest: now + HOUR_MS })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: {
          count: sql`case when ${isOver} then 1 else ${rateLimits.count} + 1 end`,
          lastRequest: sql`case when ${isOver} then ${now + HOUR_MS} else ${rateLimits.lastRequest} end`,
        },
      })
      .returning()
  )
  if (!row || row.count <= max) return 0
  return Math.max(1, Math.ceil((row.lastRequest - now) / 1000))
}

/** One that didn't go out after all: room for one more, however many were
 *  refused meanwhile. */
export const giveBack = (db: AuthQueries, key: Hourly, max: number) =>
  timedQuery("foundation.auth.give-back", () =>
    db
      .update(rateLimits)
      .set({ count: sql`least(${rateLimits.count}, ${max}) - 1` })
      .where(eq(rateLimits.key, key))
  )

export const startOver = (db: AuthQueries, key: Hourly) =>
  timedQuery("foundation.auth.start-over", () =>
    db.delete(rateLimits).where(eq(rateLimits.key, key))
  )
