// What was spent (SPEC-foundation C4, ADR 0012). A call sets its worst case
// aside before it starts, and one at a time does so: however many ask at
// once, together they stay under the cap.
import { and, eq, inArray, sql } from "void/db"
import type { AuthDatabase } from "../auth/adapter.ts"
import { timedQuery } from "../db.ts"
import type { Json } from "../idempotency/claim.ts"
import { spendEntries } from "../schema.ts"
import type { Caps } from "./caps.ts"
import { microsOf } from "./money.ts"

/** Longer than a call may take (TIMEOUT_MS): whoever held it is gone. And
 *  shorter than a job with four attempts waits before its last. */
export const LOST_MS = 7 * 60 * 1000

export const monthOf = (now: Date) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

export type Reservation = {
  outcome: "reserved" | "answered" | "capped" | "in-flight" | "other-input"
  /** Only of one that is reserved. */
  id: string | null
  /** Only of one that is answered. */
  answer: unknown
}

/** All of it is in the database's own function (db/migrations, `spend`): one
 *  trip, and nobody waits in line for somebody else's network. */
export async function reserve(
  db: AuthDatabase,
  asked: { task: string; key: string; inputHash: string; model: string },
  worstMicros: number,
  { monthCents, taskCents }: Caps,
  now = new Date()
): Promise<Reservation> {
  const taskCap = taskCents === undefined ? null : microsOf(taskCents)
  const at = (time: Date) => sql`${time.toISOString()}::timestamptz`
  const [reservation] = await timedQuery("spend.ledger.reserve", () =>
    db
      .select({
        outcome: sql<Reservation["outcome"]>`outcome`,
        id: sql<string | null>`entry`,
        answer: sql<unknown>`kept`,
      })
      .from(
        sql`spend_reserve(${asked.task}, ${asked.key}, ${asked.inputHash}, ${asked.model}, ${worstMicros}, ${microsOf(monthCents)}, ${taskCap}, ${at(now)}, ${at(monthOf(now))}, ${at(new Date(now.getTime() - LOST_MS))})`
      )
  )
  if (!reservation) throw new Error("spend_reserve always says something")
  return reservation
}

/** What became of it. Without `micros` nobody knows what it cost, and it
 *  stays the most it could be. */
export async function settle(
  db: AuthDatabase,
  id: string,
  {
    micros,
    ...rest
  }: {
    micros: number | undefined
    inputTokens?: number
    outputTokens?: number
    answer?: Json
  }
): Promise<void> {
  const isKnown = micros !== undefined
  await timedQuery("spend.ledger.settle", async () =>
    db
      .update(spendEntries)
      .set({
        ...rest,
        status: isKnown ? "settled" : "unknown",
        ...(isKnown && { micros, settledAt: new Date() }),
      })
      .where(
        and(
          eq(spendEntries.id, id),
          // Late, but still the truth: another may have given up on it.
          inArray(spendEntries.status, ["held", "unknown"])
        )
      )
  )
}
