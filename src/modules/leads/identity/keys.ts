// Who is who (SPEC-leads, ADR 0014): what a sighting is recognised by, and
// what two leads have in common.
import { QuestionReason } from "../contract.ts"
import type { Sighting, Source } from "../record/sighting.ts"
import { tidyName } from "./name.ts"
import { registrable, siteKey } from "./website.ts"

/** A `name` is only ever a hint. */
export type KeyType = "domain" | "page" | "email" | "profile" | "board" | "name"
export type LeadKey = { type: KeyType; value: string; isIdentity: boolean }

/** The surest key a sighting has is its identity: the same one, the same
 *  lead. It comes first; the others only make a question. */
export function keysOf(source: Source, sighting: Sighting): LeadKey[] {
  const { website, email, profile } = sighting
  const name = tidyName(sighting.name)
  const sure = [
    website ? siteKey(website) : null,
    email ? { type: "email" as const, value: email } : null,
    profile
      ? {
          type: "profile" as const,
          // As it was written: in some networks capitals make another account.
          value: `${profile.network}:${profile.account}`,
        }
      : null,
  ].filter((key) => key !== null)
  const [identity = boardKey(source, sighting, name), ...rest] = sure
  const mailDomain = email && registrable(email.slice(email.indexOf("@") + 1))
  const hints = [
    ...rest,
    ...(mailDomain ? [{ type: "domain" as const, value: mailDomain }] : []),
    ...(name ? [{ type: "name" as const, value: name }] : []),
  ].filter((hint) => !identity || !isSame(identity, hint))
  return [
    ...(identity ? [{ ...identity, isIdentity: true }] : []),
    ...hints.map((hint) => ({ ...hint, isIdentity: false })),
  ]
}

/** A company that a job board only names. Not a person, who can share a name,
 *  nor a place: a town has two bakeries of one name. */
function boardKey(source: Source, sighting: Sighting, name: string | null) {
  if (sighting.facts.type !== "job" || sighting.kind !== "business") return null
  return name ? { type: "board" as const, value: `${source.id}:${name}` } : null
}

type Key = Pick<LeadKey, "type" | "value">
const isSame = (a: Key, b: Key) => a.type === b.type && a.value === b.value

/** The surest first. */
export const REASONS = QuestionReason.options
export type Reason = QuestionReason

export const REASON_OF: Record<KeyType, Reason> = {
  domain: "website",
  page: "website",
  email: "email",
  profile: "profile",
  board: "name",
  name: "name",
}

/** A key that both have, and for how many of the two it is the identity. */
type Shared = { reason: Reason; identities: number }

/** "same" when it is certain. Else the reasons to ask the owner "Is this the
 *  same?", none when they are two. */
export function compare(
  a: readonly LeadKey[],
  b: readonly LeadKey[]
): "same" | Reason[] {
  const shared: Shared[] = a.flatMap((one) =>
    b
      .filter((other) => isSame(one, other))
      .map((other) => ({
        reason: REASON_OF[one.type],
        identities: Number(one.isIdentity) + Number(other.isIdentity),
      }))
  )
  if (shared.some(({ identities }) => identities === 2)) return "same"
  // Two sites with one name are two businesses.
  const isNameEnough = !(hasSite(a) && hasSite(b))
  const found = shared
    .filter(isOwnSite)
    .map(({ reason }) => reason)
    .filter((reason) => reason !== "name" || isNameEnough)
  return REASONS.filter((reason) => found.includes(reason))
}

/** Two addresses at gmail.com have nothing in common: the site has to be the
 *  own one of one of them. */
const isOwnSite = ({ reason, identities }: Shared) =>
  reason !== "website" || identities === 1

const hasSite = (keys: readonly LeadKey[]) =>
  keys.some(
    ({ type, isIdentity }) => isIdentity && REASON_OF[type] === "website"
  )
