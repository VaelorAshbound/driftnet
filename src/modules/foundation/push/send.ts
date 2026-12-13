// One Web Push message from the Worker to a browser (DN-9, ADR 0001):
// RFC 8291 aes128gcm encryption and an RFC 8292 VAPID signature, both from
// @block65/webcrypto-web-push on WebCrypto. The library pads every body to
// the same size, so the push service can't tell messages apart by length.
// Payloads pass through the push service (Google for Chrome): no lead data.
import { buildPushPayload } from "@block65/webcrypto-web-push"
import { timedFetch } from "../http/fetch.ts"
import { log } from "../log.ts"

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

export type PushPayload = { title: string; body: string; url: `/${string}` }

export type SendOptions = {
  /** Seconds the push service keeps an undelivered message (≤ 24 h). */
  ttl: number
  urgency?: "low" | "normal" | "high"
  /** A newer message with the same topic replaces an undelivered one. */
  topic?: string
}

export type SendOutcome = {
  status: "sent" | "expired" | "rejected"
  pushStatus: number
}

// The push services of Chrome (also Edge's Chromium on Android, Brave),
// Firefox, Safari and Windows. The Worker fetches the endpoint the browser
// gave, so anything else would let a caller aim the Worker at any host.
const PUSH_HOSTS = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
])
const PUSH_HOST_SUFFIXES = [".notify.windows.com"]

/** An https URL on a known push service, default port, no credentials. */
export function isPushEndpoint(endpoint: string): boolean {
  let url: URL
  try {
    url = new URL(endpoint)
  } catch {
    return false
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) {
    return false
  }
  return (
    PUSH_HOSTS.has(url.hostname) ||
    PUSH_HOST_SUFFIXES.some((suffix) => url.hostname.endsWith(suffix))
  )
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
