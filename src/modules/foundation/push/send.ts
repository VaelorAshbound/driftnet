// One Web Push message from the Worker to a browser (DN-9, ADR 0001):
// RFC 8291 aes128gcm encryption and an RFC 8292 VAPID signature, both from
// @block65/webcrypto-web-push on WebCrypto. The library pads every body to
// the same size, so the push service can't tell messages apart by length.
// Payloads pass through the push service (Google for Chrome): no lead data.
import { buildPushPayload } from "@block65/webcrypto-web-push"
import { timedFetch } from "../http/fetch.ts"
import { log } from "../log.ts"
import { isPushEndpoint } from "#/lib/push-subscription.ts"

export { isPushEndpoint }

/** PushSubscription.toJSON() from the browser. */
export type PushSubscriptionJson = {
  endpoint: string
  expirationTime: number | null
  keys: { p256dh: string; auth: string }
}

/** VAPID keys as base64url: the raw public point and the private `d`. */
export type VapidKeys = {
  subject: string
  publicKey: string
  privateKey: string
}

export type PushPayload = {
  title: string
  body: string
  url: `/${string}`
  /** One with the same tag takes the place of the one before. */
  tag?: string
}

export type SendOptions = {
  /** Seconds the push service keeps an undelivered message (≤ 24 h). */
  ttl: number
  urgency?: "low" | "normal" | "high"
  /** A newer message with the same topic replaces an undelivered one. */
  topic?: string
}

/** One that takes a message and never answers must not hold up the others, nor
 *  the job until its time is up. */
const ANSWERS_WITHIN_MS = 10_000

export type SendOutcome = {
  status: "sent" | "expired" | "rejected"
  pushStatus: number
}

function outcome(pushStatus: number): SendOutcome {
  if (pushStatus >= 200 && pushStatus < 300) {
    return { status: "sent", pushStatus }
  }
  // RFC 8030 §7.3: the subscription is gone; delete it, never retry.
  if (pushStatus === 404 || pushStatus === 410) {
    return { status: "expired", pushStatus }
  }
  return { status: "rejected", pushStatus }
}

/** sendPush with this app's keys (src/server/push.ts). */
export type PushSender = (
  subscription: PushSubscriptionJson,
  payload: PushPayload,
  options: SendOptions
) => Promise<SendOutcome>

/** Encrypts, signs and posts one message. Logs the host, never the path. */
export async function sendPush(
  subscription: PushSubscriptionJson,
  payload: PushPayload,
  vapid: VapidKeys,
  options: SendOptions
): Promise<SendOutcome> {
  if (!isPushEndpoint(subscription.endpoint)) {
    throw new Error("Subscription endpoint is not a push service")
  }
  const { ttl, urgency, topic } = options
  const request = await buildPushPayload(
    { data: payload, options: { ttl, urgency, topic } },
    subscription,
    vapid
  )
  const response = await timedFetch("push", subscription.endpoint, {
    method: "POST",
    // A 3xx would lead off the allowlist: it counts as rejected instead.
    redirect: "manual",
    signal: AbortSignal.timeout(ANSWERS_WITHIN_MS),
    headers: request.headers,
    body: request.body,
  })
  const result = outcome(response.status)
  const host = new URL(subscription.endpoint).hostname
  const fields = { host, pushStatus: result.pushStatus }
  if (result.status === "rejected") log.warn("foundation.push.rejected", fields)
  else log.info(`foundation.push.${result.status}`, fields)
  return result
}
