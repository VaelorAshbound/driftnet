// What is left of a lead that was deleted (SPEC-leads, "The three months, and
// deleting"): a hash that nobody without the key can turn back, or try names
// against.
import { createHmac } from "node:crypto"
import { log } from "#/modules/foundation"
import type { LeadKey } from "../identity/keys.ts"

/** An item is one thing at its source: a place that has no website is only
 *  known by it. An entry is what the owner typed in the form. */
export type Mark = { type: LeadKey["type"] | "item" | "entry"; value: string }
export type HashOf = (mark: Mark) => string

/** Read at each use: while the Worker starts there are no secrets yet. */
export type HashKey = () => string | undefined

/** Without the key it throws: nobody may slip back in because it is gone
 *  (docs/runbooks/lead-hash-key.md). */
export function hashWith(readKey: HashKey): HashOf {
  // A line end that was pasted with it would make it another key.
  const key = readKey()?.trim()
  if (!key) {
    log.error("leads.hash-key.missing")
    throw new Error("LEAD_HASH_KEY is not set")
  }
  return ({ type, value }) =>
    createHmac("sha256", key).update(`${type}:${value}`).digest("base64url")
}
