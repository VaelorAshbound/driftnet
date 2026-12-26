# Spec: leads — V1

Status: approved by the owner, 2026-12-25 (with three changes the same day: where the words of a
search are kept, more events in L4, the mutation test for `join`)
Module 2 of 14 in [CAPABILITY-MAP.md](CAPABILITY-MAP.md). Work item: DN-61. Depends on
`foundation` only. Shared rules (ids, errors, pages, versions, idempotency, logs) are
[SPEC-foundation C0](SPEC-foundation.md); this file says only what is new.

## Objective

One place for everyone Driftnet might work for. Every source puts what it finds here, and every
later module (contacts, scoring, proof pages, outreach, inbox, pipeline) asks here who a lead is
and where things stand. When it is done, the owner can add a lead by hand, look through leads on
the phone, keep or dismiss them, write notes, and see all that happened with one, and module 3
can start to fill it without a change here.

### User stories

1. As the owner, I open Leads and see the new ones, newest first; one tap saves or dismisses
   one, and a dismissal can be taken back.
2. As the owner, I open a lead and see who it is, where it was found, the original posts, my
   notes, and everything that happened, in order.
3. As the owner, I see a business once, also when three sources found it. If Driftnet isn't
   sure, it asks me; if I join two by mistake, I can take them apart again.
4. As the owner, I add a lead myself with a website or a name.
5. As the owner, I can delete a lead for good, and one who asked for that never comes back.
6. As a stranger whose data was found, I am forgotten after two months if the owner never
   wrote to me and didn't save me.

## Decided by the owner (2026-12-25)

1. **A lead is one business or one person**, not one opportunity. A place on the map and a job
   post of the same bakery are one lead with two sightings.
2. **Two months** (three until 2026-12-26): personal data of a lead that was never contacted and
   not saved goes 60 days after a source last saw it. One that was dismissed goes 30 days after the
   dismissal, and leaves a one-way code, so it doesn't come back as new.
3. **Adding by hand:** a form. Sharing a page from the phone comes later.

## Chosen in this spec (say so if you want another)

1. **Joined by itself only when it is certain** (same website, for example); anything less is a
   question to the owner. A wrong join mixes two strangers; a missed one costs one tap.
2. **The map's full catalogue doesn't live here.** `sources-places` keeps its own table and hands
   over the ones worth a look. Leads is built for 50,000, not for every business of a country.
3. **A note of yours counts as saving**, unless the lead is dismissed: your own words never
   disappear by surprise.
4. **A chain with one website is one lead**, with many places: there is one site to repair.
5. **A dismissed lead stays dismissed** when a source sees it again, and that doesn't keep its
   data any longer.

## Words

| Word | Meaning |
|---|---|
| Lead | One business or one person |
| Sighting | One thing at a source that shows the lead: a place, a post, a job, a launch, or your own entry |
| Key | What a lead is recognised by: a website's domain, an email, a profile |
| Hint | A key that isn't certain: it makes a question, never a join |
| Event | One line of the timeline |

## Scope

### 1. Who is who

Each sighting has **one identity**: the first of these that it has. The rest become hints.

| Order | Key | Example (made up) | Notes |
|---|---|---|---|
| 1 | `domain` | `larkhaven-bakery.example` | The registrable domain by the Public Suffix List, private part included: two shops on one shop builder are two leads. No `www`, no path |
| 2 | `page` | `social.example/larkhaven` | For a website on a platform many share (social networks, link pages): host and account. The list of platforms is ours, in one file. On any other site, `/@name`, `/~name`, `/users/name`, `/user/name` and `/u/name` are that member's, but not the site's own pages there (`/users/login`). A mail service (`gmail.com`) is nobody's website |
| 3 | `email` | `owner@example.com` | The whole address, lowercase. Its domain alone is only a hint |
| 4 | `profile` | `hacker-news:jordansample` | Network and account. An id that never changes where there is one, not a handle |
| 5 | `board` | `sources-jobs.jobicy:example studio` | A company a job board only names: source and tidied name. Anywhere else a name alone recognises nobody (by hand, a place, a person): each is its own lead |

- Same identity, same lead. The database decides, with a unique index: two sources that find the
  same business in the same second make one lead.
- A **hint** that meets another lead's key makes the question "Is this the same?" on both leads: a
  profile seen with two companies, a mail address at a lead's domain, or the same tidied name when
  one of the two has no website. Two websites with the same name are two businesses: no question.
  At most five questions for a lead.
- Answers: **Same** joins them, **Not the same** is remembered and never asked again. After a join it
  counts for the lead that stayed, and said while leads are joined it counts for each of them, also
  after they are taken apart (owner, 2026-12-26).
- **Joining:** the older lead stays. Sightings, keys, notes and events move to it; the further
  status counts (won, then talking, lost, contacted, saved, new), and dismissed only when both were.
  The earlier `contactedAt` counts, and it is permanent if a module had set either of them. What the
  older lead doesn't have (website, category, country) it gets from the other. The other's id keeps
  working: it answers with the lead it became, and its row stays until that lead goes: no list,
  count, search or change shows it. Its days ("The two months, and deleting") count from when either
  was seen last; the day of a status counts only when both had the same one.
- **Taking apart** (ADR 0016) puts back what came with each, for as long as the lead exists:
  sightings, keys, notes and events, and the status, `contactedAt`, website, category and country from
  before the join, but for what the owner changed since. `lastSeenAt` is worked out again from each
  lead's own sightings; the days of both start again from that day (`taken_apart_at`). What came
  after the join stays with the lead that stayed, a new status too, but for a sighting: it goes to
  the lead whose site or item it was found by, with the website, category and country it said. A
  message sent in between counts for both. A website of the joined one that the owner had chosen
  meanwhile goes back with it. `version` rises on both, never back. It also remembers "Not the same",
  or the question would return.

### 2. Status

| Status | Meaning | Set by |
|---|---|---|
| `new` | Nobody decided yet | a source, or your own entry |
| `saved` | You want this one | owner |
| `contacted` | A first message went out | `outreach`, owner |
| `talking` | They answered | `inbox`, owner |
| `won` / `lost` | How it ended | `pipeline`, owner |
| `dismissed` | Not for you | owner |

- A module only moves a lead forward: new or saved → contacted → talking → won or lost, and
  lost → talking when they write again. A step may be left out (new → talking). Any other move, back,
  to where it is already, or between won and lost, answers `changed: false` and changes nothing.
- No module moves a dismissed lead: it gets `DISMISSED` and must stop. `outreach` asks right
  before it sends.
- The owner may set any status. `contactedAt` is set by the first move to contacted or further. Set
  by a module it is never cleared: whoever got a message counts as contacted, whatever the status
  says. Set by the owner it goes when the owner goes back to new or saved (a wrong tap), unless a
  module has moved the lead since, also when that move changed nothing.

### 3. The two months, and deleting

- A job, `leads.forget`, runs every night. It deletes a lead when **all** of this holds: status
  `new` for more than 60 days, and last seen before them too, or `dismissed` for more than 30 days,
  whenever it was seen (`status_at` is when the status last changed: who is brought back has all
  60 days again); taken apart, if it ever was, before those days too; `contactedAt` is empty; not
  joined into another (that one goes only with the lead that stayed); and no note (a note doesn't
  hold a dismissed one). It locks as L1 says and looks for notes after. It also
  deletes notes that were removed more than a day ago; until then they hold nothing and don't count.
  Everything of the lead goes in one step: sightings, keys, events, notes, and what later modules
  keep about it.
- Seen again at its source means the 60 days of a new one start again. So a business that is still
  on the map stays; an old post goes. **For every source of a later module:** what it wants to keep
  it has to see again within 60 days.
- In its last 7 days, by the latest of those dates, a new lead says "Leaves in 5 days". Saving it
  keeps it.
- **What stays behind** (`lead_tombstones`): for a dismissed lead and for a deleted one, a keyed
  hash (HMAC-SHA-256, key in the secret `LEAD_HASH_KEY`) of each identity and of each item at its
  source (a place without a website is known by nothing else), the reason (`dismissed`, `deleted`,
  `on-request`) and the day. On request, of every site, page, address and profile its
  sightings had, or they could come back by another one; never of a name or a mail domain, which
  others share. A sighting is refused when any of its keys is there `on-request`, or another
  spelling of one (`identity/spellings.ts`: a member's page on that site, a part of that page, the
  account of a page, `lark.tumblr.com` for `tumblr.com/lark`); for `dismissed`
  and `deleted` only its identity or its item counts, and only while no lead has it: once you added
  them again, their sources may come too. An item that is known and names such a site is refused as
  well. It costs that a whole site that asked keeps its members' pages out too, also by hand. Not
  covered: the site itself, when only a page on it asked (`social.example` after
  `social.example/@one`), or everybody there would be kept out.
  Not covered either, all rare and each a choice (DN-92):
  - A link that names nobody (`doordash.com/store/…`) can come again, by hand or by a source under
    another item.
  - A link whose owner is only a guess (`youtube.com/lark`, `instagram.com/stories/lark/1`,
    `tumblr.com/blog/view/lark`, `patreon.com/en-US/lark`) finds who asked, but isn't remembered,
    or a stranger could be kept out for good. After a request for a lead that shows nothing else,
    it can come again, also by that link. After `m.one.example/@one`, `one.example/@one` can.
  - A site that an account links to (`lark.substack.com`) is neither looked up nor remembered:
    mostly it is the network's own. Its page there is, and so is the link `open.substack.com/pub/lark`.
  - A member's page that we can't read (`/members/one.1`, `/profile/one`, `/member.php?u=12`, on a
    site that isn't on our list) counts as the whole site. After a request by one who gave that as
    their website, nobody else there can come. After `/user/` a word we don't know is taken for the
    name (`/user/public?id=1`), so all members at such a link count as one.
  - A company's page at LinkedIn and an account of the same name, which can be a person's.
  - An address that an account linked to before its source changed it. The account is remembered.
  - The app's own database role could delete a request's row. Only `removeTombstones` deletes there,
    and it leaves those.
  - A form sent again more than 30 days after the first time (a tab left open), when its lead was
    deleted meanwhile, adds that lead again: `claim()` has forgotten the entry by then. Not when they
    asked for it: then it is refused, as always (owner, 2026-12-26: leave it).

  Nothing stays of a new one that ran out: if it posts again, it is new again.
- **Delete for good** on a lead's page, after a question, with one choice: "They asked for it".
  Then no source and no form can add it again, nor can a lead be given its website. Without it, a
  source can't (it hears `DISMISSED`), you can: `lead.add` answers `added`. Somebody known only by
  a name you typed can't be recognised later.
- **They asked, and another lead has something of theirs** (owner, 2026-12-26): their other
  business stays, and you would write to them again. So with "They asked for it" the question names
  the other leads with an address, an account or a site of theirs (`lead.alsoTheirs`), and you decide
  about each. Before deleting and not after: once the lead is gone, nobody can say what it shared.
  A name, a mail service or the company they write from is nobody's own. It names whoever has the same
  address, account, site or page, in any spelling that Driftnet looks for, also one that is only a
  guess, or the very same link, unless that is a site's front page. Somebody who only has a page on
  their site isn't named, though a request keeps them out. "None" means that it found none. At most
  20 at a time.
- A dismissed one that you add by hand comes back, and Driftnet says that you dismissed it once.
  Adding by hand, or giving a lead that website, removes the tombstone, or its sources would still
  hear `DISMISSED`.
- **For later modules:** each column that holds a lead's id has a foreign key to `leads` with `ON
  DELETE CASCADE`, written by hand in the migration. A test reads the database's own catalogue and
  fails on a `…lead_id`, or one of this module's own (`came_with_id`, `merged_into_id`, the two of
  `lead_not_same` and of `lead_joins`), without one. One has none on purpose: `called_with_id` of an
  event, which stays with its lead when the other one goes. Files (screenshots) are the later
  module's own to delete.
- Known limits, to be honest about: a deleted lead is still in Neon's restore history until that
  runs out, and what the phone kept for offline reading goes after at most 7 days (ADR 0013).
- All tables here are in `PERSONAL_DATA`, with `erase: "delete"`. Not `lead_tombstones`: deleting
  its row would let the person back in, so its hash is under `notPersonal`, with that reason.

### 4. Screens

Each one is a prototype first (`/prototype`, the owner chooses), then built, as in foundation.

| Screen | What it does |
|---|---|
| **Leads** (the tab) | Views New, Saved, In contact, Closed, Dismissed, with counts; search by name or website; filter by source. A row: name, website, where it was last seen and when, one line of the newest post. Save and Dismiss are buttons on the row, each with Undo. The view and filter are in the address; the words of a search are kept in the browser's history entry, never in a URL: Cloudflare's logs and traces keep every address, and a search can be a person's name |
| **A lead** (`/leads/<id>`) | Name, website, place, status; "Is this the same?" when there is a question; notes; sightings with the original text and a link; the timeline. Save, Dismiss, change status, edit, take apart, delete for good |
| **Add a lead** (a sheet) | Website or name, and a note. If it is known: "You have this one already", with a link to it, except when it already has 100 notes (nothing was saved then) |
| **Is this the same?** | Both side by side, what matches is marked, Same or Not the same |

- States for each: loading, empty (each view its own words; New says when the next search is, once
  a source exists), nothing found, load failed, offline (read only), changed on another device,
  and a lead that is gone.
- No swipe on a row: sideways changes the tab. Buttons do it.
- Today stays as it is; it gets leads together with `scoring`.
- Text from strangers is shown as text, never as HTML. Links are `http` or `https` only and open
  with `rel="noopener noreferrer"`.
- The answers of `lead.list`, `lead.overview`, `lead.get`, `lead.sightings` and `lead.timeline` are
  kept for offline reading. Any write of this module drops them all, as ADR 0013 does for the others.
- The Leads page starts at 153.1 kB of the 160 kB of JavaScript a page may have: the screens load
  after the frame, as Jobs does.

### 5. What foundation has to share (no change in what it does)

- Screens of other modules need foundation's page helpers (the API call, kept answers, connection,
  page watch). Today only foundation may import them, and they know only foundation's procedures.
  The plan's first task opens them up, with an ADR. If that touches a rule in `CONSTRAINTS.md`, the
  owner is asked first.
- `/leads/$leadId` joins the places a notification may open.

## Contracts

Designed with `api-and-interface-design`, on top of SPEC-foundation C0. After approval, changes
are **additive only**: new optional fields, new procedures, new members of an open list. The
schemas and types are the contract; the tables here say what a type can't.

### L0. Rules for both sides

- **Promised:** what is written here. **Not promised**, so nobody may build on it: the text of an
  error, the order of questions, the order of two things of the same millisecond, how long a call
  takes.
- **Open lists** may grow: `facts.type`, a source's id, an event's `type`. Whoever reads one has a
  branch for what it doesn't know. **Closed lists:** `LeadStatus`, `LeadKind`, the views.
- **A joined lead's old id works everywhere** and means the lead that stayed. Where an
  answer has a `leadId`, it is the one that counts now; whoever saved the old one saves that instead.
- **Who fills a field:** the first sighting. Later ones only fill what is empty; what is there stays,
  since the owner may have corrected it. A website the owner took away stays away.
- **`version` rises** when the name, website, kind or status changes, and when leads are joined or
  taken apart. Not for a sighting that fills no website, a note or an event: a source at work must
  not make the owner's tap fail.
- **Validated once:** a source parses with `SightingInput`, a screen's input is parsed by the
  procedure. Inside, the types are trusted.
- **Every write may be sent again**, and says below what makes it safe. Each is one transaction, and
  a unique index or a lock decides who is first, never a look before a write.

### L1. For other modules (`#/modules/leads`)

```ts
export type LeadId = Id<"Lead">
export type LeadKind = "business" | "person"
export type LeadStatus =
  "new" | "saved" | "contacted" | "talking" | "won" | "lost" | "dismissed"

export type Lead = {
  leadId: LeadId
  kind: LeadKind
  name: string
  website: string | null // http(s)
  category: string | null // a slug, from the source
  country: string | null // ISO 3166-1 alpha-2, upper case
  status: LeadStatus
  contactedAt: Date | null
  lastSeenAt: Date
  createdAt: Date
  version: number
}

/** A source, defined once by the module that reads it, listed in src/server like jobs. */
export type Source = {
  id: `${ModuleId}.${string}` // "sources-jobs.hacker-news"
  name: string // what the owner reads: "Hacker News"
}

/** Given once, in src/server: the Worker's secret, and every module's sources. */
export type LeadsAccess = {
  hashKey: () => string | undefined
  sources: readonly Source[]
}
export type LeadsDeps = { db: Database; leads: LeadsAccess }

export type Facts =
  | { type: "place"; address?: string; city?: string; region?: string; phone?: string }
  | { type: "post" }
  | { type: "job"; pay?: string; work?: "freelance" | "contract" | "temporary" | "gig"; isRemote?: boolean }
  | { type: "launch"; tagline?: string }
  | { type: "by-hand" }

export type SightingFields = {
  itemId: string // the source's own id for it, ≤ 200
  seenAt: Date // when the source was read, not when this is called
  kind: LeadKind
  name: string // ≤ 200
  website?: string
  email?: string
  /** Who posted it. `network` and not the source: two sources can read one network. */
  profile?: { network: string; account: string; name?: string; url?: string }
  country?: string
  category?: string
  title?: string // ≤ 300
  text?: string // plain text, ≤ 8,000
  url?: string // where to see it
  postedAt?: Date
  facts: Facts
}
/** Only `SightingInput.parse()` makes one: what wasn't checked doesn't compile. */
export type Sighting = SightingFields & z.$brand<"Sighting">
export declare const SightingInput: z.ZodType // its output is a Sighting

export type Recorded =
  | { ok: true; leadId: LeadId; isNewLead: boolean; isNewSighting: boolean }
  | { ok: false; reason: "DISMISSED" | "DELETED_ON_REQUEST" }

/** At most 100, of one source. One answer for each, in the same order. */
export declare function recordSightings(
  deps: LeadsDeps, source: Source, sightings: readonly Sighting[]
): Promise<Recorded[]>

/** `formerIds`: of the leads that were joined into it. A module's own rows may have them. */
export declare function readLead(db: Database, leadId: LeadId): Promise<
  | { ok: true; lead: Lead; formerIds: LeadId[] }
  | { ok: false; reason: "NOT_FOUND" }
>

export type StoredSighting = SightingFields & {
  sightingId: Id<"Sighting">
  sourceId: string
  createdAt: Date
}
/** Newest first. Of a lead that is gone: an empty page. */
export declare function readSightings(
  db: Database, leadId: LeadId, page: { cursor?: string; limit?: number }
): Promise<Page<StoredSighting>>

/** What is new or changed since `cursor`, oldest change first; null starts at the beginning.
 *  Keep the cursor it gives, also when nothing came: it goes on from there. */
export declare function readLeadChanges(
  db: Database, from: { cursor: string | null; limit?: number }
): Promise<{ leads: Lead[]; cursor: string | null }>

export declare function moveLead(db: Database, move: {
  leadId: LeadId
  to: "contacted" | "talking" | "won" | "lost"
  by: ModuleId
  at: Date // when it happened
}): Promise<
  | { ok: true; changed: boolean; status: LeadStatus }
  | { ok: false; reason: "NOT_FOUND" | "DISMISSED" }
>

export declare function addLeadEvent(db: Database, event: {
  leadId: LeadId
  type: `${ModuleId}.${string}` // "outreach.first-message-sent"
  key: string // from what happened, never from the attempt
  at: Date
  title: string // what the owner reads, ≤ 120
  detail?: string // ≤ 500
  url?: `/${string}` // a page of the app
}): Promise<
  | { ok: true; isNew: boolean }
  | { ok: false; reason: "NOT_FOUND" | "IDEMPOTENCY_KEY_REUSED" }
>
```

**`SightingInput`** also cleans: no NUL, no `\p{Cf}` but U+200C/U+200D, text cut by UTF-16 length
without halving a character, only `http(s)` links, no date later than now. A website that isn't one is
left out, and the sighting stays; without a name or an item id it is refused.

**`recordSightings`**
- *Again:* the source and `itemId` are the key. The same item is one sighting; a later `seenAt`
  brings its text up to date, an older one (a job that ran late) changes nothing.
- *Each by itself:* a refused one doesn't stop the rest. If the database fails, it throws; those
  before it are saved, and sending the whole batch again is right.
- An item that comes back with another website stays with its lead; the new key is a hint.
- *A deletion in the same moment:* deleting, `leads.forget`, recording, `lead.add` and `lead.update`
  all lock in one order: first each key they are about (`pg_advisory_xact_lock`, sorted), then the
  lead; then they read the tombstones. Who deletes reads the lead's keys before, and again after: if
  they changed, it starts over; the nightly job leaves that lead for the next night. An index can't
  decide this one: the tombstone is in another table.
- `DISMISSED` and `DELETED_ON_REQUEST` are final: don't try again, don't keep the item.
- Without `LEAD_HASH_KEY` it throws, as deleting and `leads.forget` do: a deleted lead must never
  slip back in because a secret is missing.

**`readLeadChanges`** is how a later module learns of leads, since `leads` may not call it.
- A lead comes again after each change: new, saved, another website, a new or changed sighting,
  joined, taken apart. Only seen again isn't a change. So the work must be safe to repeat.
- There is no filter by status on purpose: with one, a lead that is saved later would lie behind
  the cursor and never come. Look at `lead.status` yourself.
- It leaves out the last minute: a change that is still being saved could otherwise land behind
  the cursor. So `changed_at` is the database's clock, and a transaction that sets it may take 30
  seconds at most (`transaction_timeout`). A joined or deleted lead just doesn't come.

**`moveLead`**
- *Again:* already there, or further, is `ok` with `changed: false`. It writes the timeline itself.
  `ok` always makes `contactedAt` permanent, also when the owner had set it.
- `outreach` calls it right **before** it sends, and sends only on `ok`. The row lock puts a
  dismissal in the same second either before (nothing goes out) or after. If the send then fails, the
  lead stays contacted: better one message too few than one to somebody dismissed.

**`addLeadEvent`**
- *Again:* the id it was called with, `type` and `key` make it one. The same with other words or
  another time is `IDEMPOTENCY_KEY_REUSED`, as C0 has it: take `at` from what happened, and send a
  retry with the id of the first try, also when the lead was joined since.

**Rows of later modules.** A table with a `lead_id` has the cascading key of "The two months, and
deleting". What must outlive a lead has none: `outreach` keeps who must never be mailed by address.

**Jobs that need `LeadsAccess`** are made by a function that gets it (`forgetLeads(hashKey)`), in
`src/server/jobs.ts`. So foundation's `JobContext` stays as it is.

Who will ask for what, checked against this:

| Module | Needs | Has |
|---|---|---|
| `sources-jobs`, `sources-places` | hand over many, safely repeated; learn which were refused | `recordSightings` |
| `contacts` | new leads, their site, addresses and authors, the country for the legal basis | `readLeadChanges`, `readSightings` |
| `scoring` | what changed, freshness, what the posts say | the same; a score to sort by is its own addition |
| `proof-pages` | who, and which category | `readLead` |
| `outreach` | may I write to them, now | `moveLead` |
| `inbox`, `pipeline` | move on, tell the timeline | `moveLead`, `addLeadEvent` |
| `public-audit` | a request becomes a lead | `recordSightings`; adds its own `facts.type` |

Not here: ways to reach somebody (`contacts`), who must never be mailed (`outreach`), money
(`pipeline`). Reading many leads by id comes when a module needs it.

### L2. For the screens (`leads/contract.ts`)

The schemas behind `Lead` and `StoredSighting` live here too, and `index.ts` hands their types on: a
contract may import nothing of the server. All `ownerOnly`, named `module.thing.verb` as
foundation's are. Where an expected answer isn't an error, it says `result`, as
`account.followEmailLink` does; everything else is C0's codes.

```ts
export type LeadView = "new" | "saved" | "in-contact" | "closed" | "dismissed"

export type LeadRow = Pick<Lead,
  "leadId" | "kind" | "name" | "website" | "status" | "lastSeenAt" | "createdAt" | "version"
> & {
  /** Its newest sighting. */
  newest: { sourceName: string; line: string | null } // ≤ 200
  hasQuestion: boolean
  leavesAt: Date | null // only in its last 7 days
}

export type LeadNote = {
  noteId: Id<"Note">; text: string; version: number; createdAt: Date; updatedAt: Date
}
export type ShownSighting = StoredSighting & { sourceName: string }
export type LeadPage = Lead & {
  leavesAt: Date | null
  sightings: Page<ShownSighting> // the first page
  notes: LeadNote[] // newest first, at most 100
  questions: { other: LeadRow; because: ("name" | "email" | "profile" | "website")[] }[] // ≤ 5
  joined: { leadId: LeadId; name: string; joinedAt: Date }[]
}
export type LeadEvent = {
  eventId: Id<"LeadEvent">; type: string; at: Date; createdAt: Date
  title: string; detail: string | null; url: string | null
}

export type AddLead = {
  entryId: Id<"Entry"> // made when the form opens
  website?: string
  name?: string // one of the two at least
  note?: string
}
export type Added =
  | { result: "added" | "known" | "was-dismissed"; leadId: LeadId }
  | { result: "deleted-on-request" }

export type UpdateLead = {
  leadId: LeadId
  patch: { name?: string; website?: string | null; kind?: LeadKind }
  expectedVersion: number
}
export type Updated =
  | { result: "saved"; version: number }
  | { result: "website-taken"; leadId: LeadId } // by this one: join them?
  | { result: "deleted-on-request" }
```

| Procedure | Input | Output | C0 codes it uses |
|---|---|---|---|
| `leads.lead.list` | `{ view, search?, sourceId?, ...PageInput }`; `search` ≤ 100 | `Page<LeadRow>`, newest first | — |
| `leads.lead.overview` | — | `{ counts: Record<LeadView, number>, sources: { sourceId, name }[] }` | — |
| `leads.lead.get` | `{ leadId }` | `LeadPage` | `NOT_FOUND` |
| `leads.lead.sightings` | `{ leadId, ...PageInput }` | `Page<ShownSighting>` | `NOT_FOUND` |
| `leads.lead.timeline` | `{ leadId, ...PageInput }` | `Page<LeadEvent>` | `NOT_FOUND` |
| `leads.lead.add` | `AddLead` | `Added` | `CONFLICT`, `IDEMPOTENCY_KEY_REUSED` |
| `leads.lead.update` | `UpdateLead` | `Updated` | `NOT_FOUND`, `CONFLICT` |
| `leads.lead.setStatus` | `{ leadId, status, expectedVersion }` | `{ version }` | `NOT_FOUND`, `CONFLICT` |
| `leads.lead.alsoTheirs` | `{ leadId }` | `{ others: { other: LeadRow, because: QuestionReason[] }[], hasMore }`, at most 20, the surest first | `NOT_FOUND` |
| `leads.lead.erase` | `{ leadId, isByRequest }` | `{ erased: boolean }` | — |
| `leads.same.join` | `{ leadId, otherId }` | `{ leadId, version }` of the one that stays | `NOT_FOUND` |
| `leads.same.takeApart` | `{ joinedId }` | `{ changed: boolean }` | `NOT_FOUND` |
| `leads.same.refuse` | `{ leadId, otherId }` | `{ changed: boolean }` | `NOT_FOUND` |
| `leads.note.save` | `{ leadId, noteId, text, expectedVersion }` | `{ version }` | `NOT_FOUND`, `CONFLICT` |
| `leads.note.remove` | `{ noteId, isRemoved }`, undone within a day | `{ changed: boolean }` | `NOT_FOUND` |

An entry by hand is a sighting like any other, of the source "Added by hand": for a known lead its
days start again, and what the lead has stays. With only a website, that is its name until a better one
is given. Input that doesn't fit is `VALIDATION_FAILED`, also a 101st note. What makes each write safe to
send again:

| Write | The second time |
|---|---|
| `lead.add` | `claim()` with `entryId`, in the same transaction: the first answer again; other content with that id is refused. Two entries with only a name are two leads and a question, since two people can share one |
| `lead.update`, `lead.setStatus` | `CONFLICT`; the screen reads again and, when it finds what it wanted, says "saved", as Settings does |
| `lead.erase`, `note.remove`, `same.refuse`, `same.takeApart` | nothing left to do: `false` |
| `same.join` | already one: the same answer. Both rows are locked, the older lead first (ADR 0016), so A+B and B+A at once can't block each other |
| `note.save` | the form makes `noteId`, version 0 is a new note. The same text again gives its version, another text `CONFLICT`. It locks the lead, so a note is never saved on one that `leads.forget` is deleting |

### L3. Tables

| Table | Holds | Rules in the database |
|---|---|---|
| `leads` | the fields of `Lead`, who set `contacted_at`, `status_at`, `changed_at`, `merged_into_id`, `taken_apart_at` | status and kind checked; times are `timestamptz(3)`; indexes `(status, created_at, id)`, read once for each status of a view, and `(changed_at, id)` |
| `lead_keys` | type, value, identity or hint, whether it ever was their website, its lead, the lead it came with | one lead per identity (partial unique index); index on (type, value) |
| `lead_sightings` | a sighting, first and last seen, its lead, the lead it came with | unique `(source_id, item_id)`; `facts` is an object |
| `lead_events` | the timeline, and the id it was called with | unique `(called_with_id, type, key)`; index `(lead_id, created_at, id)` |
| `lead_notes` | text ≤ 5,000, version, `removed_at`, the lead it came with | — |
| `lead_joins` | the joined lead and the one it went into, `joined_at`, and what the one that stayed had before: status, `contacted_at` and who set it, website, category, country | one row for a joined lead |
| `lead_not_same` | the two leads, and the two they were when the owner said it, the smaller id first | primary key of the latter two |
| `lead_tombstones` | hash, reason, day | the app may add and remove, not change |

Hacker News, map and board ids are a source's own, so they make a sighting unique, not a lead.

### L4. Logged

Ids, counts and sources, never a name, address, website or text: `leads.sightings.recorded` (source,
how many new, known, refused), `leads.lead.added`, `.moved` (from, to, by), `.joined`,
`.taken-apart`, `.updated` (the names of the changed fields), `.erased` (reason), `leads.move.refused`
(by, reason), `leads.changes.read` (how many, how far behind), `leads.note.saved` and `.removed`,
`leads.question.asked` (reason) and `.refused`, `leads.add.refused` and `leads.update.refused` (they
asked to be deleted), `leads.forget.finished` and `leads.forget.stopped` (how many),
`leads.hash-key.missing`.

## Tech Stack

As foundation, and one new dependency: **`tldts`** (7.6.10, MIT, only on the server) for registrable
domains, with `allowPrivateDomains: true`. By hand it would be wrong for `co.uk` and for every
shop builder. It knows no social networks: that list is ours. Search is a plain `ILIKE` on name and
website, with no extension: enough for 50,000 rows.

## Commands

Those of `AGENTS.md`; nothing new. Most used here:

```
Task check:  pnpm check:task
DB tests:    pnpm test:db
Browser:     pnpm test:browser
E2E:         pnpm test:e2e
Migration:   pnpm exec void db generate, then pnpm db:migrate
```

## Project Structure

```
src/modules/leads/
  index.ts        → L1                     contract.ts  → L2
  schema.ts       → L3                     api/         → the procedures
  identity/       → keys, tidied names, platforms (pure, no database)
  record/         → sightings into leads   join/        → join, take apart
  same/           → the questions
  status/         → who may move what      forget/      → the nightly job, erase, hashes
  ui/             → list, lead, add, same
src/routes/_app/leads.tsx, leads_.$leadId.tsx
test/db/leads*.test.ts    e2e/leads.spec.ts
docs/adr/0014-…           → what makes two leads the same
```

## Code Style

As SPEC-foundation. An example of this module's own:

```ts
/** Two addresses at gmail.com have nothing in common: the site has to be the
 *  own one of one of them. */
const isOwnSite = ({ reason, identities }: Shared) =>
  reason !== "website" || identities === 1
```

## Testing Strategy

- **Unit (Vitest, PGlite):** each rule of "Who is who" in a table of made-up pairs; every move of
  "Status", allowed and refused; the 60 and 30 days at their edges; hostile text (200,000 spaces, hidden
  characters, half characters, `javascript:` links).
- **DB (`test/db/`, Neon, as the app role):** the races, rights, cascades, and that the list and the
  changes use their indexes.
- **Browser:** each screen and state, both themes, axe with nothing incomplete.
- **E2E:** add, save, dismiss and undo, join and take apart, delete, offline reading, two devices.
- **Mutation:** `leads/identity/**`, `leads/status/**`, `leads/same/**`, `leads/join/**` and
  `leads/forget/**` join the critical list: a mistake there mixes strangers, keeps what must go, or writes to somebody who
  was dismissed.
- Test data is made up only (`example.com`, "Jordan Sample", "Larkhaven").

## Boundaries

- **Always:** as `AGENTS.md`; new personal columns into `PERSONAL_DATA` in the same commit; text
  from a source only through the `Sighting` schema.
- **Ask first:** a new key type or a hint that joins by itself; another number than 60 and 30 days;
  production migrations and setting `LEAD_HASH_KEY`; a change to `CONSTRAINTS.md`.
- **Never:** join on a hint without the owner; log or push who a lead is; send a lead to an AI model
  or any outside service from this module; import from a later module.

## Success Criteria

1. At least 60 made-up pairs, same and different, among them `co.uk`, two shops on one shop builder,
   two pages of one social network, a free mail address and a chain: none is joined wrongly, and
   each uncertain one makes its question.
2. 20 calls at once with the same business from different sources make one lead with 20 sightings
   (DB test). The same batch twice changes no count.
3. Join, then take apart: both leads are as before, field by field but for `version` (DB test); the
   old id answers with the right lead before and after.
4. A move that a module may not make changes nothing, and a dismissed lead can't become
   contacted, also when the dismissal comes in the same moment (DB test).
5. On day 60 a new lead is there, a day later it is gone; a dismissed one goes after day 30. Nothing is
   left in any table with a `lead_id`. Saved, contacted and noted ones stay. Saving it in the same moment either keeps it whole
   or says that it is gone (DB test).
6. A dismissed and forgotten lead seen again is refused; one deleted on request can't be added by
   hand either. The tombstones hold no text of the lead.
7. With 50,000 leads a page of the list uses its index with no sort, and a search takes under
   200 ms in the database.
8. The owner adds, saves, dismisses, undoes, notes, joins and deletes on the Xiaomi 17 Ultra, with
   the thumb of one hand, and accepts the screens.
9. In airplane mode the list and a lead that was opened can be read; every button that writes says
   that it needs a connection.
10. axe finds nothing, and nothing incomplete, on every screen and state in both themes; Lighthouse
    and the 160 kB hold.
11. No name, address, website or text of a lead in any log line, push or error answer (tested with a
    marked lead).
12. A made-up source and a made-up later module, written only against L1 in a test, work without a
    change here: the source fills the store, the other finds every lead through `readLeadChanges`, also
    one saved long after it was found and one whose save was slow.
13. Each write of L2 sent twice, one after the other and at once, does its work once (DB test).

## Out of Scope (Deferred)

- Sharing a page from the phone into Driftnet: the owner's choice, the form comes first.
- Sorting by score, and leads on Today: with `scoring`, the first to know which matter.
- Why a lead was dismissed: with `scoring` or `radar`, the first to read it.
- Many at once (dismiss 20): when real numbers show the need.
- Search in posts and notes: names and websites first.
- Export of a lead's data: with `pipeline`, as foundation's export.
- Finding that two domains are one business because one leads to the other: `audit` sees redirects.
- How long won and lost leads are kept: `pipeline`, which knows what the law wants of invoices.

## Open Questions

None.
