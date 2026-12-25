// The key a browser gets notifications with (ADR 0001).

/** A base64url key as the bytes PushManager.subscribe() takes. */
export function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64url.replaceAll("-", "+").replaceAll("_", "/"))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

/** Whether it was made with this key: with another it can't get ours. */
export function sameKey(
  subscription: { options: { applicationServerKey: ArrayBuffer | null } },
  key: Uint8Array
): boolean {
  const own = subscription.options.applicationServerKey
  if (!own) return false
  const bytes = new Uint8Array(own)
  return bytes.length === key.length && bytes.every((b, i) => b === key[i])
}
