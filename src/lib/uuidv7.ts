// UUIDv7 (RFC 9562 §5.7): 48-bit Unix milliseconds, then random bits, so ids
// sort by creation time. Used for request ids now and record ids later
// (SPEC-foundation C0). Web Crypto only: runs in the Worker and the browser.

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")

export function uuidv7(now: () => number = Date.now): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  let ms = now()
  for (let i = 5; i >= 0; i -= 1) {
    bytes[i] = ms % 256
    ms = Math.floor(ms / 256)
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70 // version 7
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80 // variant 10
  const h = hex(bytes)
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** The creation time, in Unix milliseconds, of a UUIDv7. */
export function timestampOf(id: string): number {
  return Number.parseInt(id.replaceAll("-", "").slice(0, 12), 16)
}
