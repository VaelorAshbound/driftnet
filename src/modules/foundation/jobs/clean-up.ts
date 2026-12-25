// Every night: what nobody needs any more goes.
import { and, isNotNull, lt } from "void/db"
import { z } from "zod"
import type { AuthDatabase } from "../auth/adapter.ts"
import { timedQuery } from "../db.ts"
import {
  idempotencyKeys,
  jobRuns,
  pushSubscriptions,
  rateLimits,
  sessions,
  spendEntries,
  verifications,
} from "../schema.ts"
import { defineJob } from "./define.ts"
import { isPast } from "./past.ts"

const DAY_MS = 24 * 60 * 60 * 1000
/** As long as a key keeps a job from running twice. More than a month: the
 *  slot of a monthly job is such a key. */
const RUNS_KEPT_DAYS = 62
const KEYS_KEPT_DAYS = 30
/** Longer than all the tries of a job take. */
const ANSWERS_KEPT_DAYS = 7

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS)

const oldRuns = (db: AuthDatabase) =>
  db
    .delete(jobRuns)
    .where(and(isPast(), lt(jobRuns.createdAt, daysAgo(RUNS_KEPT_DAYS))))

export const cleanUp = defineJob({
  id: "foundation.clean-up",
  title: "Clean up",
  payload: z.object({}),
  maxAttempts: 3,
  timeoutSeconds: 60,
  schedule: { every: "day", hour: 3 },
  async run(_, { db }) {
    await timedQuery("foundation.clean-up.runs", async () => oldRuns(db))
    await timedQuery("foundation.clean-up.keys", async () =>
      db
        .delete(idempotencyKeys)
        .where(lt(idempotencyKeys.createdAt, daysAgo(KEYS_KEPT_DAYS)))
    )
    // Codes, links and trusted devices: over is over.
    await timedQuery("foundation.clean-up.verifications", async () =>
      db.delete(verifications).where(lt(verifications.expiresAt, daysAgo(1)))
    )
    // Each says where from and on what: no longer than it is of use.
    await timedQuery("foundation.clean-up.sessions", async () =>
      db.delete(sessions).where(lt(sessions.expiresAt, daysAgo(1)))
    )
    await timedQuery("foundation.clean-up.push", async () =>
      db
        .delete(pushSubscriptions)
        .where(lt(pushSubscriptions.removedAt, daysAgo(1)))
    )
    // What it cost stays, what it said goes.
    await timedQuery("foundation.clean-up.answers", async () =>
      db
        .update(spendEntries)
        .set({ answer: null })
        .where(
          and(
            isNotNull(spendEntries.answer),
            lt(spendEntries.createdAt, daysAgo(ANSWERS_KEPT_DAYS))
          )
        )
    )
    await timedQuery("foundation.clean-up.rate-limits", async () =>
      db
        .delete(rateLimits)
        .where(lt(rateLimits.lastRequest, daysAgo(1).getTime()))
    )
    return { status: "done" }
  },
})
