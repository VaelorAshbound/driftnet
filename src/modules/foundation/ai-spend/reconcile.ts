// What did the calls cost of which nobody knows? OpenRouter says what our key
// has used this month; what we can't account for is theirs.
import { and, eq, gte, inArray, lt, sql } from "void/db"
import { z } from "zod"
import type { AuthDatabase } from "../auth/adapter.ts"
import { timedQuery } from "../db.ts"
import { defineJob, type JobsDeps } from "../jobs/define.ts"
import { enqueue } from "../jobs/enqueue.ts"
import { log } from "../log.ts"
import { spendEntries } from "../schema.ts"
import { LOST_MS, monthOf } from "./ledger.ts"
import { centsOf } from "./money.ts"

/** OpenRouter counts a call a little later than it answers. */
const SETTLED_MS = 60 * 60 * 1000

const ago = (ms: number) => new Date(Date.now() - ms)
/** On a row whose cost was worked out here, not said with an answer. */
const ESTIMATED = "estimated"
const isAi = eq(spendEntries.service, "openrouter")

const giveUpOnLost = (db: AuthDatabase) =>
  timedQuery("spend.reconcile.lost", async () =>
    db
      .update(spendEntries)
      .set({ status: "unknown" })
      .where(
        and(
          eq(spendEntries.status, "held"),
          lt(spendEntries.createdAt, ago(LOST_MS))
        )
      )
  )

/** Of this month only: OpenRouter's number starts again on the first. An
 *  older one stays what it could have been at most. */
const unknown = (db: AuthDatabase, month: Date) =>
  timedQuery("spend.reconcile.unknown", () =>
    db
      .select({ id: spendEntries.id, micros: spendEntries.micros })
      .from(spendEntries)
      .where(
        and(
          isAi,
          eq(spendEntries.status, "unknown"),
          gte(spendEntries.createdAt, month),
          lt(spendEntries.createdAt, ago(SETTLED_MS))
        )
      )
  )

async function accountedFor(db: AuthDatabase, month: Date) {
  const [sum] = await timedQuery("spend.reconcile.known", () =>
    db
      .select({
        micros: sql`coalesce(sum(${spendEntries.micros}), 0)`.mapWith(Number),
        said: sql`coalesce(sum(${spendEntries.micros}) filter (where ${spendEntries.note} is distinct from ${ESTIMATED}), 0)`.mapWith(
          Number
        ),
        calls: sql`count(*)`.mapWith(Number),
      })
      .from(spendEntries)
      .where(
        and(
          isAi,
          eq(spendEntries.status, "settled"),
          gte(spendEntries.createdAt, month),
          lt(spendEntries.settledAt, ago(SETTLED_MS))
        )
      )
  )
  if (!sum) throw new Error("a sum is always one row")
  return sum
}

export const reconcileSpend = defineJob({
  id: "foundation.reconcile-spend",
  title: "Check what AI cost",
  payload: z.object({}),
  maxAttempts: 3,
  timeoutSeconds: 60,
  async run(_, { db, signal }, { ai }) {
    await giveUpOnLost(db)
    const month = monthOf(new Date())
    const calls = await unknown(db, month)
    if (calls.length === 0)
      return { status: "skipped", reason: "The cost of every call is known." }

    // In this order, and only what settled a while ago: everything that is in
    // OpenRouter's number and not in ours counts as theirs. Too much, never
    // too little.
    const known = await accountedFor(db, month)
    const used = await ai.usedThisMonth(signal)
    // Each of ours was rounded up by less than a millionth. Any less than that
    // isn't about our calls: another key, or the month turned meanwhile. What
    // was estimated here before is left out: it may have been too much.
    const isOurs =
      used + known.calls >= known.said &&
      monthOf(new Date()).getTime() === month.getTime()
    if (!isOurs) {
      log.warn("spend.month.unexplained", { calls: calls.length })
      return {
        status: "skipped",
        reason: "OpenRouter's number is not about these calls.",
      }
    }
    const most = calls.reduce((sum, { micros }) => sum + micros, 0)
    const cost = Math.min(most, Math.max(0, used - known.micros))
    let after = 0
    for (const { id, micros } of calls) {
      const share = Math.ceil((micros * cost) / most)
      after += share
      await timedQuery("spend.reconcile.settle", async () =>
        db
          .update(spendEntries)
          .set({
            status: "settled",
            micros: share,
            note: ESTIMATED,
            settledAt: new Date(),
          })
          .where(
            and(eq(spendEntries.id, id), eq(spendEntries.status, "unknown"))
          )
      )
    }
    log.info("spend.month.reconciled", {
      calls: calls.length,
      differenceCents: centsOf(most - after),
    })
    return {
      status: "done",
      summary: `Found out what ${calls.length} ${calls.length === 1 ? "call" : "calls"} cost.`,
    }
  },
})

/** Once an hour: is there anything to find out? At most once a day, so that
 *  an OpenRouter that doesn't answer isn't a failed job every hour. */
export async function reconcileIfNeeded(
  deps: JobsDeps,
  now: Date
): Promise<void> {
  const [open] = await timedQuery("spend.reconcile.look", () =>
    deps.db
      .select({ id: spendEntries.id })
      .from(spendEntries)
      .where(
        and(
          isAi,
          inArray(spendEntries.status, ["held", "unknown"]),
          gte(spendEntries.createdAt, monthOf(now)),
          lt(spendEntries.createdAt, new Date(now.getTime() - SETTLED_MS))
        )
      )
      .limit(1)
  )
  if (!open) return
  const day = now.toISOString().slice(0, 10)
  await enqueue(deps, reconcileSpend, {}, { idempotencyKey: day })
}
