// Once quiet hours are over: what came meanwhile, as one notification.
import { and, asc, eq, inArray, lt } from "void/db"
import { z } from "zod"
import { timedQuery } from "../db.ts"
import { defineJob, type JobsDeps } from "../jobs/define.ts"
import { hashOf } from "../idempotency/claim.ts"
import { enqueue } from "../jobs/enqueue.ts"
import { log } from "../log.ts"
import { heldNotifications, jobRuns } from "../schema.ts"
import { deliver } from "./deliver.ts"
import { isPlace } from "./places.ts"
import { quietNow, readPreferences } from "./preferences.ts"
import type { PushPayload } from "./send.ts"

const HOUR_MS = 60 * 60 * 1000
/** What nobody took for so long is old news: the app has it. */
const KEPT_MS = 48 * HOUR_MS

/** It comes this long after quiet hours: one that is being held in their last
 *  second is still in it. */
export const GRACE_SECONDS = 30

type Held = typeof heldNotifications.$inferSelect

/** Two that say the same are one on the phone: a push service that took it and
 *  didn't get to say so gets it twice. Another night's is another. */
export const tagOf = async (dedupeKeys: readonly string[]) =>
  (await hashOf(dedupeKeys.toSorted())).slice(0, 32)

/** One is told as it is; more become a list of what they were about. */
export function summaryOf(held: readonly Held[], tag: string): PushPayload {
  const [first] = held
  const isOne = first && held.length === 1 && isPlace(first.url)
  if (isOne) {
    const { title, body, url } = first
    return { title, body, url: url as `/${string}`, tag }
  }
  const titles = [...new Set(held.map(({ title }) => title))].join(" · ")
  return {
    title: `${held.length} notifications from quiet hours`,
    // The app cuts it as well (src/sw-push.ts); an emoji is never split.
    body: Array.from(titles).slice(0, 140).join(""),
    url: "/",
    tag,
  }
}

export const quietSummary = defineJob({
  id: "foundation.quiet-summary",
  title: "Notifications after quiet hours",
  payload: z.object({ until: z.iso.datetime() }),
  maxAttempts: 6,
  timeoutSeconds: 60,
  async run(_, { db }, { push }) {
    // They may have been moved since, or last longer than a message can wait.
    const stillUntil = await quietNow(db)
    if (stillUntil)
      return {
        status: "retry",
        afterSeconds:
          (stillUntil.getTime() - Date.now()) / 1000 + GRACE_SECONDS,
        reason: "It is still quiet.",
      }
    const held = await timedQuery("foundation.push.held", () =>
      db
        .select()
        .from(heldNotifications)
        .orderBy(asc(heldNotifications.createdAt))
    )
    if (held.length === 0)
      return { status: "skipped", reason: "Nothing was held." }
    // Muted since: gone, without a word.
    const { mutedKinds } = await readPreferences(db)
    const muted = new Set<string>(mutedKinds)
    const wanted = held.filter(({ kind }) => !muted.has(kind))
    const tag = await tagOf(wanted.map(({ dedupeKey }) => dedupeKey))
    const devices =
      wanted.length > 0
        ? await deliver({ db, push }, summaryOf(wanted, tag))
        : 0
    const told = held.map(({ dedupeKey }) => dedupeKey)
    await timedQuery("foundation.push.held-told", async () =>
      db
        .delete(heldNotifications)
        .where(inArray(heldNotifications.dedupeKey, told))
    )
    return {
      status: "done",
      summary: `${wanted.length} held, sent to ${devices} device${devices === 1 ? "" : "s"}`,
    }
  },
})

/** Once an hour: what is still held although it isn't quiet. Its summary
 *  failed for good, or waits for an end that was moved since. */
export async function tellHeld(deps: JobsDeps, now: Date) {
  if (!deps.jobs.some(({ id }) => id === quietSummary.id)) return
  const { db } = deps
  const old = new Date(now.getTime() - KEPT_MS)
  const dropped = await timedQuery("foundation.push.drop-held", () =>
    db
      .delete(heldNotifications)
      .where(lt(heldNotifications.createdAt, old))
      .returning({ kind: heldNotifications.kind })
  )
  if (dropped.length > 0)
    log.warn("push.notification.dropped", { held: dropped.length })
  const [held] = await timedQuery("foundation.push.still-held", () =>
    db.select().from(heldNotifications).limit(1)
  )
  if (!held || (await quietNow(db))) return
  // One that runs before the next look does it.
  const [coming] = await timedQuery("foundation.push.summary-coming", () =>
    db
      .select({ id: jobRuns.id })
      .from(jobRuns)
      .where(
        and(
          eq(jobRuns.jobId, quietSummary.id),
          inArray(jobRuns.status, ["queued", "running"]),
          lt(jobRuns.dueAt, new Date(now.getTime() + HOUR_MS))
        )
      )
      .limit(1)
  )
  if (coming) return
  const hour = new Date(Math.floor(now.getTime() / HOUR_MS) * HOUR_MS)
  const until = hour.toISOString()
  // Not the end of quiet hours: that one's key is used up.
  await enqueue(
    deps,
    quietSummary,
    { until },
    { idempotencyKey: `late:${until}` }
  )
}
