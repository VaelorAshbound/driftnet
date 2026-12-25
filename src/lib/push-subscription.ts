// What a browser gives us to send to (PushSubscription.toJSON()), checked as
// the stranger's input it could be.
import { z } from "zod"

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

/** base64url without padding, exactly as long as `bytes` bytes encode. */
const base64Url = (bytes: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .length(Math.ceil((bytes * 4) / 3))

/**
 * An uncompressed point on P-256 (RFC 8291 needs one): importing it is the
 * check. The 0x04 prefix is checked first because Node also imports the
 * hybrid form (0x06/0x07), which workerd refuses. Zod runs this even after
 * the format check failed, so bad base64 is a false too.
 */
async function isP256Point(base64: string): Promise<boolean> {
  try {
    const binary = atob(base64.replaceAll("-", "+").replaceAll("_", "/"))
    const raw = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    if (raw[0] !== 4) return false
    await crypto.subtle.importKey(
      "raw",
      raw,
      { name: "ECDH", namedCurve: "P-256" },
      false,
      []
    )
    return true
  } catch {
    return false
  }
}

export const PushSubscriptionInput = z.object({
  endpoint: z.string().max(2048).refine(isPushEndpoint),
  expirationTime: z.number().nullable().default(null),
  // An uncompressed P-256 point and a 16-byte auth secret (RFC 8291).
  keys: z.object({
    p256dh: base64Url(65).refine(isP256Point),
    auth: base64Url(16),
  }),
})
