// What one lead gets from another when they are joined, and what goes back
// when they are taken apart (SPEC-leads, "Who is who"). Pure: every order of
// joining and taking apart is tried in a test.
import type { LeadId, LeadStatus } from "../contract.ts"
import { type Contact, isContacted } from "../status/moves.ts"

/** What two leads can both have. */
export type Shared = Contact & {
  status: LeadStatus
  website: string | null
  hasNoWebsite: boolean
  category: string | null
  country: string | null
}

const FURTHER: Record<LeadStatus, number> = {
  dismissed: 0,
  new: 1,
  saved: 2,
  contacted: 3,
  lost: 4,
  talking: 5,
  won: 6,
}

const NO_CONTACT: Contact = { contactedAt: null, contactedBy: null }

/** The earliest one counts, and it is sure when a module set any of them. */
export function firstContact(...contacts: Contact[]): Contact {
  const real = contacts.filter(({ contactedAt }) => contactedAt !== null)
  const [first] = real.toSorted(
    (a, b) => Number(a.contactedAt) - Number(b.contactedAt)
  )
  if (!first) return NO_CONTACT
  const sure = real.find(({ contactedBy }) => contactedBy !== "owner")
  return {
    contactedAt: first.contactedAt,
    contactedBy: (sure ?? first).contactedBy,
  }
}

/** The lead that stays, once it has the other one in it. */
export function merge(stays: Shared, joined: Shared): Shared {
  const isFurther = FURTHER[joined.status] > FURTHER[stays.status]
  return {
    ...firstContact(stays, joined),
    status: isFurther ? joined.status : stays.status,
    website: stays.website ?? (stays.hasNoWebsite ? null : joined.website),
    hasNoWebsite: stays.hasNoWebsite,
    category: stays.category ?? joined.category,
    country: stays.country ?? joined.country,
  }
}

const isSameContact = (a: Contact, b: Contact) =>
  Number(a.contactedAt) === Number(b.contactedAt) &&
  a.contactedBy === b.contactedBy

/** What nobody touched since goes from how it was to how it would have been. */
function settle(
  now: Shared,
  was: Shared,
  wouldBe: Shared,
  /** What went to both. */
  since = NO_CONTACT
): Shared {
  const status = now.status === was.status ? wouldBe.status : now.status
  const settled = firstContact(isSameContact(now, was) ? wouldBe : now, since)
  // Who is in contact has a day for it. The message was the other's, so it is
  // only the owner who says so here.
  const contact: Contact =
    isContacted(status) && settled.contactedAt === null
      ? { contactedAt: now.contactedAt, contactedBy: "owner" }
      : settled
  const site =
    now.website === was.website && now.hasNoWebsite === was.hasNoWebsite
      ? wouldBe
      : now
  return {
    status,
    contactedAt: contact.contactedAt,
    contactedBy: contact.contactedBy,
    website: site.website,
    hasNoWebsite: site.hasNoWebsite,
    category: now.category === was.category ? wouldBe.category : now.category,
    country: now.country === was.country ? wouldBe.country : now.country,
  }
}

/** What a source said of the one that goes after another was joined too: that
 *  one's `before` doesn't know it. */
function filled(before: Shared, gone: Shared): Shared {
  const { website, hasNoWebsite, category, country } = merge(before, gone)
  return { ...before, website, hasNoWebsite, category, country }
}

export type Join = {
  leadId: LeadId
  intoId: LeadId
  /** What the lead that stayed had until then. */
  before: Shared
  /** The first message of a module after it: it went to both. */
  since: Contact
}
export type Family = {
  /** In the order they happened. */
  joins: readonly Join[]
  /** Each lead: the one that stays as it is now, a joined one as it was. */
  leads: ReadonlyMap<LeadId, Shared>
}

/** As if this one had never been joined, but for what changed since. */
export function takeOut(family: Family, joinedId: LeadId): Family {
  const leads = new Map(family.leads)
  const joins = family.joins.map((join) => ({ ...join }))
  const lead = (id: LeadId): Shared => {
    const found = leads.get(id)
    if (!found) throw new Error("a joined lead without its row")
    return found
  }
  const indexOf = (id: LeadId) => joins.findIndex((join) => join.leadId === id)

  let index = indexOf(joinedId)
  let join = joins[index]
  if (!join) throw new Error("not joined")
  const out = join
  const joined = lead(joinedId)
  let was = merge(out.before, joined)
  let wouldBe = out.before
  let since = out.since
  let gone = joined
  while (join) {
    const { intoId } = join
    // What was joined into it after: each had this one's things before it.
    for (const later of joins.slice(index + 1)) {
      if (later.intoId !== intoId) continue
      const { before } = later
      later.before = settle(before, was, wouldBe, out.since)
      was = merge(filled(before, gone), lead(later.leadId))
      wouldBe = merge(later.before, lead(later.leadId))
    }
    const now = lead(intoId)
    if (!isSameContact(now, was)) since = firstContact(since, now)
    const next = settle(now, was, wouldBe, out.since)
    leads.set(intoId, next)
    // And it may be in another one itself.
    gone = now
    index = indexOf(intoId)
    join = joins[index]
    if (join) {
      was = merge(join.before, now)
      wouldBe = merge(join.before, next)
    }
  }
  leads.set(joinedId, { ...joined, ...firstContact(joined, since) })
  return { joins: joins.filter((one) => one !== out), leads }
}
