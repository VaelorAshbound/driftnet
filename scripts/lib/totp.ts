// The six digits an authenticator app shows (RFC 6238), for the scripts and
// tests that need one. The app itself leaves this to Better Auth.
import { createHmac } from "node:crypto"

const PERIOD_MS = 30_000

/** `secret` as Better Auth keeps it: the text itself, not base32. */
export function totp(secret: string, at: number): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(at / PERIOD_MS)))
  const mac = createHmac("sha1", secret).update(counter).digest()
  const start = mac.readUInt8(mac.length - 1) & 0xf
  const number = mac.readUInt32BE(start) & 0x7fff_ffff
  return String(number % 1_000_000).padStart(6, "0")
}

/** The code of now, or one just before or after, as Better Auth allows. */
export function isRightCode(secret: string, code: string, at: number): boolean {
  const digits = code.replace(/\s/g, "")
  return [-1, 0, 1].some((n) => totp(secret, at + n * PERIOD_MS) === digits)
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

/** RFC 4648, without padding: how authenticator apps take a secret. */
export function base32(text: string): string {
  const bits = [...Buffer.from(text)]
    .map((byte) => byte.toString(2).padStart(8, "0"))
    .join("")
  return (bits.match(/.{1,5}/g) ?? [])
    .map((five) => ALPHABET.charAt(Number.parseInt(five.padEnd(5, "0"), 2)))
    .join("")
}

/** What the QR code holds. */
export function setupUri(secret: string, email: string): string {
  const how = new URLSearchParams({
    secret: base32(secret),
    issuer: "Driftnet",
    digits: "6",
    period: "30",
  })
  return `otpauth://totp/Driftnet:${encodeURIComponent(email)}?${how}`
}
