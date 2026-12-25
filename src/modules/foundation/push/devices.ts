// The browsers that get notifications, as the Notifications screen shows and
// changes them (SPEC-foundation C5).
import { and, asc, eq, isNotNull, isNull } from "void/db"
import type { z } from "zod"
import { sharedError } from "../api/errors.ts"
import type { AuthDatabase } from "../auth/adapter.ts"
import type { PushView } from "../contract.ts"
import { timedQuery } from "../db.ts"
import type { RunnerDeps } from "../jobs/define.ts"
import { log } from "../log.ts"
import { pushSubscriptions } from "../schema.ts"
import { forget, sendTo } from "./deliver.ts"
import { quietHoursNow, readPreferences } from "./preferences.ts"
import { newId } from "#/lib/ids.ts"
import type { PushSubscriptionInput } from "#/lib/push-subscription.ts"

/** `endpoint`: of the browser that asks. It gets no other's back. */
export async function readPush(
  db: AuthDatabase,
  endpoint: string | undefined
): Promise<PushView> {
  const [devices, preferences, quiet] = await Promise.all([
    timedQuery("foundation.push.list", () =>
      db
        .select()
        .from(pushSubscriptions)
        .where(isNull(pushSubscriptions.removedAt))
        .orderBy(asc(pushSubscriptions.createdAt))
    ),
    readPreferences(db),
    quietHoursNow(db),
  ])
  return {
    devices: devices.map((device) => ({
      id: device.id,
      label: device.deviceLabel,
      createdAt: device.createdAt,
      isThis: device.endpoint === endpoint,
    })),
    ...preferences,
    ...quiet,
  }
}

/** The same browser again gets the same row, with its keys of now. */
export async function subscribe(
  db: AuthDatabase,
  {
    subscription: { endpoint, keys },
    deviceLabel,
  }: {
    subscription: z.output<typeof PushSubscriptionInput>
    deviceLabel: string
  }
): Promise<{ id: string }> {
  const now = { ...keys, deviceLabel, removedAt: null }
  const [row] = await timedQuery("foundation.push.subscribe", () =>
    db
      .insert(pushSubscriptions)
      .values({ endpoint, ...now })
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: now })
      .returning({ id: pushSubscriptions.id })
  )
  if (!row) throw new Error("An upsert gave no row")
  log.info("push.subscription.added")
  return row
}

/** Nothing reaches it from now on. Its row stays until the nightly clean-up,
 *  for Undo: only that browser could make a new one. */
export async function setRemoved(
  db: AuthDatabase,
  id: string,
  isRemoved: boolean
): Promise<boolean> {
  const { removedAt } = pushSubscriptions
  const changed = await timedQuery("foundation.push.remove", () =>
    db
      .update(pushSubscriptions)
      .set({ removedAt: isRemoved ? new Date() : null })
      .where(
        and(
          eq(pushSubscriptions.id, id),
          isRemoved ? isNull(removedAt) : isNotNull(removedAt)
        )
      )
      .returning({ id: pushSubscriptions.id })
  )
  if (changed.length === 0) return false
  log.info(`push.subscription.${isRemoved ? "removed" : "restored"}`)
  return true
}

/** One now, to this device only, whatever is muted or quiet. */
export async function sendTest(
  { db, push }: Pick<RunnerDeps, "db" | "push">,
  id: string
): Promise<{ status: "sent" | "expired" }> {
  const [device] = await timedQuery("foundation.push.device", () =>
    db
      .select()
      .from(pushSubscriptions)
      .where(
        and(eq(pushSubscriptions.id, id), isNull(pushSubscriptions.removedAt))
      )
  )
  if (!device) throw sharedError("NOT_FOUND")
  const status = await sendTo(
    { push },
    device,
    {
      title: "Notifications work",
      body: "This is what they look like on this device.",
      url: "/more/notifications",
      // Its own: one that takes the place of another makes no sound.
      tag: `test:${newId()}`,
    },
    // One that comes later than that is a failed test.
    { ttl: 600, urgency: "high" }
  )
  if (status === "rejected") throw sharedError("UPSTREAM_FAILED")
  if (status === "expired") await forget(db, [device])
  return { status }
}
