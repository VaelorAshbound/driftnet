// Before somebody who asked is deleted: which other leads have something of
// theirs? Those stay, and the owner would write to the same person again.
import { and, eq, inArray, ne, notInArray, or, type SQL, sql } from "void/db"
import { timedQuery } from "#/modules/foundation"
import type { AlsoTheirs, LeadId, QuestionReason } from "../contract.ts"
import type { Queries } from "../db.ts"
import { type LeadKey, REASON_OF, REASONS } from "../identity/keys.ts"
import {
  likelyPagesOf,
  pagesOf,
  sitesAround,
  spellingsOf,
  writtenKey,
} from "../identity/spellings.ts"
import { type RowDeps, withRows } from "../list/rows.ts"
import { readLead } from "../record/read.ts"
import { leadKeys, leads, leadSightings } from "../schema.ts"
import { theirKeys, theirLinks } from "./erase.ts"

const MOST = 20

type Key = Pick<LeadKey, "type" | "value">
type Found = { ok: true; also: AlsoTheirs } | { ok: false; reason: "NOT_FOUND" }

export async function alsoTheirs(
  { db, sources }: RowDeps & { db: Queries },
  asked: LeadId
): Promise<Found> {
  const answer = await readLead(db, asked)
  if (!answer.ok) return answer
  const found = await othersWith(db, answer.lead.leadId)
  const others = await withRows({ db, sources }, found.slice(0, MOST))
  return { ok: true, also: { others, hasMore: found.length > MOST } }
}

/** The surest first, then the newest. The database only finds who could be
 *  one: each is compared here, in every spelling. */
async function othersWith(db: Queries, leadId: LeadId) {
  const [keys, links] = await timedQuery("leads.also-theirs.theirs", () =>
    Promise.all([theirKeys(db, leadId), theirLinks(db, leadId)])
  )
  const theirs = [...keys, ...links.flatMap(likelyPagesOf)]
  const pages = new Set(links.filter(isPage))
  if (theirs.length + pages.size === 0) return []
  const found = await couldBe(db, leadId, theirs, pages)
  return surestFirst(sharedWith(theirs, pages, found))
}

type Shared = Map<LeadId, Set<QuestionReason>>

/** What each of those found really has of theirs. */
function sharedWith(
  theirs: readonly Key[],
  pages: ReadonlySet<string>,
  [withKey, seen, shown]: Awaited<ReturnType<typeof couldBe>>
): Shared {
  const reasons = new Map(
    theirs.map((key) => [writtenKey(key), REASON_OF[key.type]])
  )
  const shared: Shared = new Map()
  const share = (otherId: LeadId, reason: QuestionReason | undefined) => {
    if (reason)
      shared.set(otherId, (shared.get(otherId) ?? new Set()).add(reason))
  }
  const shareIfTheirs = (otherId: LeadId, key: Key) => {
    for (const one of spellingsOf(key))
      share(otherId, reasons.get(writtenKey(one)))
  }
  for (const { otherId, ...key } of withKey) shareIfTheirs(otherId, key)
  for (const { otherId, website, account } of [...seen, ...shown])
    for (const link of [website, account]) {
      if (link === null) continue
      for (const key of pagesAround(link)) shareIfTheirs(otherId, key)
      if (pages.has(link)) share(otherId, "website")
    }
  return shared
}

/** Not the site that a page is on: a request keeps its members away, but they
 *  aren't who asked. A site that is theirs for sure comes with `pagesOf`. */
const pagesAround = (link: string) => [
  ...sitesAround(link).filter(({ type }) => type === "page"),
  ...pagesOf(link),
]

function surestFirst(shared: Shared) {
  return [...shared]
    .map(([otherId, because]) => ({
      otherId,
      because: REASONS.filter((reason) => because.has(reason)),
    }))
    .toSorted(
      (a, b) => surest(a) - surest(b) || (a.otherId < b.otherId ? 1 : -1)
    )
}

const surest = ({ because: [first = "name"] }: { because: QuestionReason[] }) =>
  REASONS.indexOf(first)

/** Two with one front page of a service have nothing in common. */
const isPage = (link: string) => {
  const { pathname, search } = new URL(link)
  return pathname + search !== "/"
}

/** Those that have the name of one of these somewhere: few enough to look at
 *  each. */
async function couldBe(
  db: Queries,
  leadId: LeadId,
  theirs: readonly Key[],
  pages: ReadonlySet<string>
) {
  const names = [
    ...new Set(theirs.flatMap(spellingsOf).map(nameIn).filter(Boolean)),
  ]
  const mailboxes = new Set(
    theirs.filter(({ type }) => type === "email").map(mailboxIn)
  )
  const hasName = (text: SQL) =>
    names.length > 0 ? sql`${text} ~* ${anyOf(names)}` : sql`false`
  const isTheirs = (link: SQL) => or(hasName(link), inArray(link, [...pages]))
  const account = sql<string | null>`${leadSightings.profile}->>'url'`
  // Of a joined one: the lead that stayed.
  const shownIn = sql<LeadId>`coalesce(${leads.mergedIntoId}, ${leads.id})`
  return Promise.all([
    timedQuery("leads.also-theirs.keys", () =>
      db
        .select({
          otherId: leadKeys.leadId,
          type: leadKeys.type,
          value: leadKeys.value,
        })
        .from(leadKeys)
        .where(
          and(
            ne(leadKeys.leadId, leadId),
            notInArray(leadKeys.type, ["name", "board"]),
            or(
              hasName(sql`${leadKeys.value}`),
              and(
                eq(leadKeys.type, "email"),
                inArray(
                  sql`replace(split_part(split_part(${leadKeys.value}, '@', 1), '+', 1), '.', '')`,
                  [...mailboxes]
                )
              )
            )
          )
        )
        .groupBy(leadKeys.leadId, leadKeys.type, leadKeys.value)
    ),
    timedQuery("leads.also-theirs.links", () =>
      db
        .select({
          otherId: leadSightings.leadId,
          website: leadSightings.website,
          account,
        })
        .from(leadSightings)
        .where(
          and(
            ne(leadSightings.leadId, leadId),
            or(isTheirs(sql`${leadSightings.website}`), isTheirs(account))
          )
        )
        .groupBy(leadSightings.leadId, leadSightings.website, account)
    ),
    timedQuery("leads.also-theirs.shown", () =>
      db
        .select({
          otherId: shownIn,
          website: leads.website,
          account: sql<null>`null`,
        })
        .from(leads)
        .where(and(ne(shownIn, leadId), isTheirs(sql`${leads.website}`)))
    ),
  ])
}

/** `lark` of `page:substack.com/@lark`: how it is in every spelling. */
const nameIn = ({ value }: Key) =>
  value.slice(value.search(/[^/:]*[/:]*$/)).replace(/^[@~]/, "")

/** One of these as a whole word, or `l` would be in nearly every link. */
const anyOf = (names: readonly string[]) => {
  const escaped = names.map((name) =>
    name.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")
  )
  return `(^|[^a-z0-9]|%[0-9a-f]{2})(${escaped.join("|")})([^a-z0-9]|$)`
}

/** `jordan` of `jor.dan+cafe@gmail.com`: as the database cuts it above. */
const mailboxIn = ({ value }: Key) =>
  value.replace(/[+@].*$/, "").replaceAll(".", "")
