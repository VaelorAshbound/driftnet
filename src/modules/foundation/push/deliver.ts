// To every browser that asked for notifications.
import { inArray, isNull } from "void/db"
import { timedQuery } from "../db.ts"
import type { RunnerDeps } from "../jobs/define.ts"
import { log } from "../log.ts"
import { pushSubscriptions } from "../schema.ts"
import type { PushPayload, SendOptions, SendOutcome } from "./send.ts"

type Deps = Pick<RunnerDeps, "db" | "push">
type Subscribed = typeof pushSubscriptions.$inferSelect

/** A day: older news is in the app anyway. */
const OPTIONS: SendOptions = { ttl: 24 * 60 * 60, urgency: "high" }

/** Those whose browser is gone: never to be asked again. */
export async function forget(db: Deps["db"], gone: readonly Subscribed[]) {
  if (gone.length === 0) return
  const ids = gone.map(({ id }) => id)
  await timedQuery("foundation.push.forget", async () =>
    db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, ids))
  )
  log.info("push.subscription.expired", { devices: gone.length })
}

/** One that couldn't even be sent is as one that wasn't taken. */
export async function sendTo(
  { push }: Pick<Deps, "push">,
  { endpoint, p256dh, auth }: Subscribed,
  payload: PushPayload,
  options = OPTIONS
): Promise<SendOutcome["status"]> {
  const to = { endpoint, expirationTime: null, keys: { p256dh, auth } }
  try {
    return (await push(to, payload, options)).status
  } catch (error) {
    // Its name only: a message could have the address in it.
    const reason = error instanceof Error ? error.name : "unknown"
    log.warn("push.notification.unsent", { reason })
    return "rejected"
  }
}

/** On how many devices it arrived: at their push service, that is. Throws when
 *  there are some and none took it, so that a job tries again. */
export async function deliver(
  deps: Deps,
  payload: PushPayload
): Promise<number> {
  const all = await timedQuery("foundation.push.devices", () =>
    deps.db
      .select()
      .from(pushSubscriptions)
      .where(isNull(pushSubscriptions.removedAt))
  )
  const outcomes = await Promise.all(
    all.map(async (device) => ({
      device,
      status: await sendTo(deps, device, payload),
    }))
  )
  const having = (status: string) =>
    outcomes.filter((one) => one.status === status)
  await forget(
    deps.db,
    having("expired").map(({ device }) => device)
  )
  const sent = having("sent").length
  if (sent === 0 && having("rejected").length > 0)
    throw new Error("No push service took the notification")
  return sent
}
