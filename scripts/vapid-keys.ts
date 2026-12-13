// Makes the VAPID key pair for Web Push (DN-9, ADR 0001), once. Prints the
// public key (it goes in src/lib/vapid.ts; browsers get it) and writes the
// private key to private/vapid-private-key (git-ignored, mode 600) without
// printing it. Upload it with the command ADR 0001 gives, then delete the
// file. Refuses to overwrite: a new pair voids every subscription.
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const target = join(import.meta.dirname, "..", "private", "vapid-private-key")
if (existsSync(target)) {
  console.error(`${target} exists: not overwriting it.`)
  process.exit(1)
}
const pair = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"]
)
const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey)
const raw = await crypto.subtle.exportKey("raw", pair.publicKey)
if (!d) throw new Error("No private key in the exported JWK")
mkdirSync(join(target, ".."), { recursive: true })
writeFileSync(target, d, { mode: 0o600, flag: "wx" })
console.log(`Public key: ${Buffer.from(raw).toString("base64url")}`)
console.log(`Private key written to ${target} (not printed).`)
