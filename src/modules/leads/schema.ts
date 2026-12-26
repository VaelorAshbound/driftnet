// The leads module's tables (SPEC-leads L3). Every change here needs a
// migration (AGENTS.md, "Database code").
import { sql } from "void/db"
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "void/schema-pg"
import type { Id } from "#/lib/ids.ts"
import type { ModuleId } from "#/modules/foundation"
import type {
  Facts,
  LeadId,
  LeadKind,
  LeadStatus,
  SightingFields,
} from "./contract.ts"
import type { KeyType } from "./identity/keys.ts"

export type { LeadId, LeadStatus }

const time = (name: string) =>
  timestamp(name, { withTimezone: true, precision: 3 })

const newId = <B extends string>() =>
  uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`)
    .$type<Id<B>>()

/** Whatever belongs to a lead goes with it. */
const leadId = (name: string) =>
  uuid(name)
    .notNull()
    .$type<LeadId>()
    .references(() => leads.id, { onDelete: "cascade" })

export const leads = pgTable(
  "leads",
  {
    id: newId<"Lead">(),
    kind: text("kind").notNull().$type<LeadKind>(),
    name: text("name").notNull(),
    website: text("website"),
    /** The owner took it away: no source fills it again. */
    hasNoWebsite: boolean("has_no_website").notNull().default(false),
    category: text("category"),
    country: text("country"),
    status: text("status").notNull().default("new").$type<LeadStatus>(),
    contactedAt: time("contacted_at"),
    /** Who set it. By a module it is sure, by the owner it can be a wrong tap. */
    contactedBy: text("contacted_by").$type<ModuleId | "owner">(),
    /** By any source: the days of a new one count from here (forget/leaves.ts). */
    lastSeenAt: time("last_seen_at").notNull(),
    /** For later modules, which ask what is new (record/changes.ts). No
     *  default: who writes a lead has to think of `changedNow`. */
    changedAt: time("changed_at").notNull(),
    /** Not for a sighting: a source at work must not make a tap fail. */
    version: integer("version").notNull().default(1),
    /** Joined: the lead that stayed, which every id leads to. This row stays as
     *  it was, for taking them apart, and no list shows it. */
    mergedIntoId: uuid("merged_into_id")
      .$type<LeadId>()
      .references((): AnyPgColumn => leads.id, { onDelete: "cascade" }),
    /** When it last got another status: the days start again from here. */
    statusAt: time("status_at"),
    /** The days start again from here. */
    takenApartAt: time("taken_apart_at"),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("leads_merged")
      .on(table.mergedIntoId)
      .where(sql`${table.mergedIntoId} is not null`),
    check("leads_not_into_itself", sql`${table.mergedIntoId} <> ${table.id}`),
    // Read backwards for the newest first, as lead_sightings_newest is.
    index("leads_in_view").on(table.status, table.createdAt, table.id),
    index("leads_changed").on(table.changedAt, table.id),
    check("leads_kind", sql`${table.kind} in ('business', 'person')`),
    check(
      "leads_contacted",
      sql`(${table.contactedAt} is null) = (${table.contactedBy} is null)`
    ),
    check(
      "leads_status",
      sql`${table.status} in ('new', 'saved', 'contacted', 'talking', 'won', 'lost', 'dismissed')`
    ),
  ]
)

/** What a lead is recognised by (ADR 0014). */
export const leadKeys = pgTable(
  "lead_keys",
  {
    id: newId<"LeadKey">(),
    leadId: leadId("lead_id"),
    /** The lead it was found for: taking leads apart puts it back there. */
    cameWithId: leadId("came_with_id"),
    type: text("type").notNull().$type<KeyType>(),
    value: text("value").notNull(),
    isIdentity: boolean("is_identity").notNull(),
    /** Somebody said that it is their website: once is enough. A domain can
     *  also be only their mail's, and then others have it too. */
    wasSite: boolean("was_site").notNull().default(false),
  },
  (table) => [
    // Two sources that find one business in the same second make one lead.
    uniqueIndex("lead_keys_one_lead")
      .on(table.type, table.value)
      .where(sql`${table.isIdentity}`),
    uniqueIndex("lead_keys_once").on(table.cameWithId, table.type, table.value),
    index("lead_keys_value").on(table.type, table.value),
    index("lead_keys_lead").on(table.leadId),
    check(
      "lead_keys_type",
      sql`${table.type} in ('domain', 'page', 'email', 'profile', 'board', 'name')`
    ),
  ]
)

export const leadSightings = pgTable(
  "lead_sightings",
  {
    id: newId<"Sighting">(),
    leadId: leadId("lead_id"),
    /** As in lead_keys. */
    cameWithId: leadId("came_with_id"),
    sourceId: text("source_id").notNull(),
    itemId: text("item_id").notNull(),
    kind: text("kind").notNull().$type<LeadKind>(),
    name: text("name").notNull(),
    website: text("website"),
    email: text("email"),
    profile: jsonb("profile").$type<NonNullable<SightingFields["profile"]>>(),
    country: text("country"),
    category: text("category"),
    title: text("title"),
    text: text("text"),
    url: text("url"),
    postedAt: time("posted_at"),
    facts: jsonb("facts").notNull().$type<Facts>(),
    firstSeenAt: time("first_seen_at").notNull(),
    lastSeenAt: time("last_seen_at").notNull(),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("lead_sightings_item").on(table.sourceId, table.itemId),
    // Read backwards for the newest first. With desc() Drizzle writes NULLS
    // LAST, which isn't what ORDER BY … DESC asks for: Postgres would sort.
    index("lead_sightings_newest").on(table.leadId, table.createdAt, table.id),
    index("lead_sightings_came_with").on(table.cameWithId),
    check("lead_sightings_kind", sql`${table.kind} in ('business', 'person')`),
    check("lead_sightings_facts", sql`jsonb_typeof(${table.facts}) = 'object'`),
  ]
)

/** Which lead went into which, and what the one that stayed had until then.
 *  Without a joined lead's own tree: that is `into_id` of another row. */
export const leadJoins = pgTable(
  "lead_joins",
  {
    leadId: uuid("lead_id")
      .primaryKey()
      .$type<LeadId>()
      .references(() => leads.id, { onDelete: "cascade" }),
    intoId: leadId("into_id"),
    /** Not when the transaction began: two that wait for each other stay in
     *  order. */
    joinedAt: time("joined_at")
      .notNull()
      .default(sql`clock_timestamp()`),
    status: text("status").notNull().$type<LeadStatus>(),
    contactedAt: time("contacted_at"),
    contactedBy: text("contacted_by").$type<ModuleId | "owner">(),
    website: text("website"),
    hasNoWebsite: boolean("has_no_website").notNull(),
    category: text("category"),
    country: text("country"),
    /** The first message of a module after it: it went to both. */
    sinceAt: time("since_at"),
    sinceBy: text("since_by").$type<ModuleId>(),
  },
  (table) => [index("lead_joins_into").on(table.intoId)]
)

/** The owner said that two are two. Said of the leads they were then: each
 *  pair once, the smaller id first. */
export const leadNotSame = pgTable(
  "lead_not_same",
  {
    leadId: leadId("lead_id"),
    otherId: leadId("other_id"),
    /** As in lead_keys. */
    cameWithId: leadId("came_with_id"),
    otherCameWithId: leadId("other_came_with_id"),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      name: "lead_not_same_once",
      columns: [table.cameWithId, table.otherCameWithId],
    }),
    index("lead_not_same_pair").on(table.leadId, table.otherId),
    index("lead_not_same_other").on(table.otherId),
    index("lead_not_same_other_came_with").on(table.otherCameWithId),
    check(
      "lead_not_same_order",
      sql`${table.cameWithId} < ${table.otherCameWithId}`
    ),
  ]
)

/** The owner's own words. */
export const leadNotes = pgTable(
  "lead_notes",
  {
    id: newId<"Note">(),
    leadId: leadId("lead_id"),
    /** As in lead_keys. */
    cameWithId: leadId("came_with_id"),
    text: text("text").notNull(),
    version: integer("version").notNull().default(1),
    /** For a day, so that it can be undone. Then `leads.forget` deletes it. */
    removedAt: time("removed_at"),
    createdAt: time("created_at").notNull().defaultNow(),
    updatedAt: time("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("lead_notes_newest").on(table.leadId, table.createdAt, table.id),
    index("lead_notes_came_with").on(table.cameWithId),
    check("lead_notes_text", sql`char_length(${table.text}) <= 5000`),
  ]
)

/** A lead's timeline: what modules and the owner did. */
export const leadEvents = pgTable(
  "lead_events",
  {
    id: newId<"LeadEvent">(),
    leadId: leadId("lead_id"),
    /** As in lead_keys. */
    cameWithId: leadId("came_with_id"),
    /** What the caller said, so that a retry finds its line after a join. No
     *  foreign key: the line stays when that lead goes. */
    calledWithId: uuid("called_with_id").notNull().$type<LeadId>(),
    type: text("type").notNull(),
    key: text("key").notNull(),
    at: time("at").notNull(),
    title: text("title").notNull(),
    detail: text("detail"),
    url: text("url"),
    /** When it is written, not when its transaction began: two that wait for
     *  each other stay in order. */
    createdAt: time("created_at")
      .notNull()
      .default(sql`clock_timestamp()`),
  },
  (table) => [
    uniqueIndex("lead_events_once").on(
      table.calledWithId,
      table.type,
      table.key
    ),
    index("lead_events_newest").on(table.leadId, table.createdAt, table.id),
    index("lead_events_came_with").on(table.cameWithId),
    check("lead_events_title", sql`char_length(${table.title}) <= 120`),
    check("lead_events_detail", sql`char_length(${table.detail}) <= 500`),
    // A page of the app, never another site.
    check("lead_events_url", sql`${table.url} ~ '^/(?![/\\\\])[^[:cntrl:]]*$'`),
  ]
)

export type TombstoneReason = "dismissed" | "deleted" | "on-request"

/** Who was deleted, for those who would bring them back (forget/hash.ts).
 *  Nothing here can be read. The app may add and remove, not change. */
export const leadTombstones = pgTable(
  "lead_tombstones",
  {
    hash: text("hash").notNull(),
    reason: text("reason").notNull().$type<TombstoneReason>(),
    day: date("day")
      .notNull()
      .default(sql`current_date`),
  },
  (table) => [
    primaryKey({
      name: "lead_tombstones_once",
      columns: [table.hash, table.reason],
    }),
    check(
      "lead_tombstones_reason",
      sql`${table.reason} in ('dismissed', 'deleted', 'on-request')`
    ),
  ]
)
