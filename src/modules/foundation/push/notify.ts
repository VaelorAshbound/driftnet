// Tells the owner something, once (SPEC-foundation C5). It is called in a job:
// when no push service answers it throws, and the job tries again.
import { and, eq } from "void/db"
import { claim } from "../idempotency/claim.ts"
import type { NotificationKind } from "../contract.ts"
import { timedQuery } from "../db.ts"
import { MAX_DELAY_SECONDS, type RunnerDeps } from "../jobs/define.ts"
import { enqueue } from "../jobs/enqueue.ts"
import { log } from "../log.ts"
import { heldNotifications, idempotencyKeys } from "../schema.ts"
import { deliver } from "./deliver.ts"
import { isPlace } from "./places.ts"
import { quietNow, readPreferences } from "./preferences.ts"
import { GRACE_SECONDS, quietSummary, tagOf } from "./summary.ts"

export type Notification = {
  kind: NotificationKind
  /** At most 60 characters. No name or address of a lead: it passes through
   *  Google's push service. "3 new replies"; the app says from whom. */
  title: string
  /** At most 140. */
  body: string
  /** A page of the app (places.ts). */
  url: `/${string}`
  /** From what happened: "drafts-ready:2026-12-12". */
  dedupeKey: string
}

const SCOPE = "foundation.notify"

export type Notified = {
  ok: true
  status: "sent" | "held-for-quiet-hours" | "muted" | "duplicate" | "no-device"
}

/** What can't wait until morning. */
const COMES_THROUGH: ReadonlySet<NotificationKind> = new Set([
  "job-failed",
  "payment-received",
])

const lengthOf = (text: string) => Array.from(text).length

function check({ title, body, url }: Notification) {
  if (!title || lengthOf(title) > 60)
    throw new RangeError("notify: a title of 1 to 60 characters")
  if (!body || lengthOf(body) > 140)
    throw new RangeError("notify: a body of 1 to 140 characters")
  if (!isPlace(url)) throw new RangeError("notify: no such page in the app")
}

type Deps = Pick<RunnerDeps, "db" | "send" | "push">

async function tell(
  deps: Deps,
  { kind, title, body, url, dedupeKey }: Notification
): Promise<Notified["status"]> {
  const { db } = deps
  const { mutedKinds } = await readPreferences(db)
  if (mutedKinds.includes(kind)) {
    log.info("push.notification.muted", { kind })
    return "muted"
  }
  const until = COMES_THROUGH.has(kind) ? undefined : await quietNow(db)
  if (until) {
    const slot = until.toISOString()
    const wait = Math.ceil((until.getTime() - Date.now()) / 1000)
    const delaySeconds = Math.min(wait + GRACE_SECONDS, MAX_DELAY_SECONDS)
    await enqueue(
      deps,
      quietSummary,
      { until: slot },
      { idempotencyKey: slot, delaySeconds }
    )
    // After that: held first and then no summary, this is tried again, and
    // would come twice.
    await timedQuery("foundation.push.hold", async () =>
      db
        .insert(heldNotifications)
        .values({ dedupeKey, kind, title, body, url })
        .onConflictDoNothing()
    )
    log.info("push.notification.held", { kind })
    return "held-for-quiet-hours"
  }
  const tag = await tagOf([dedupeKey])
  const devices = await deliver(deps, { title, body, url, tag })
  if (devices === 0) {
    log.info("push.notification.no-device", { kind })
    return "no-device"
  }
  log.info("push.notification.sent", { kind, devices })
  return "sent"
}

/** Whether notify() has dealt with it, so that nobody has to ask again. Also
 *  when it was cut off halfway: it may have been sent, and is never sent twice.
 *  One that surely wasn't sent leaves no key. */
export async function wasNotified(
  db: Deps["db"],
  dedupeKey: string
): Promise<boolean> {
  const { scope, key } = idempotencyKeys
  const known = await timedQuery("foundation.push.was-notified", async () =>
    db
      .select({ key })
      .from(idempotencyKeys)
      .where(and(eq(scope, SCOPE), eq(key, dedupeKey)))
  )
  return known.length > 0
}

export async function notify(
  deps: Deps,
  notification: Notification
): Promise<Notified> {
  check(notification)
  const { kind, dedupeKey } = notification
  const claimed = await claim(deps.db, {
    scope: SCOPE,
    key: dedupeKey,
    payload: { kind },
  })
  // An attempt before this one died in the middle: it may have been sent, or
  // not. That is no "duplicate", and the job must not end as if all was well.
  if (!claimed.ok)
    throw new Error(`notify: ${kind} is unsettled (${claimed.reason})`)
  if (claimed.replayed) {
    log.info("push.notification.duplicate", { kind })
    return { ok: true, status: "duplicate" }
  }
  let status: Notified["status"]
  try {
    status = await tell(deps, notification)
  } catch (error) {
    await claimed.release()
    throw error
  }
  await claimed.finish({ status })
  return { ok: true, status }
}
