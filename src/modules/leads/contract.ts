// What the leads screens ask, and get (SPEC-leads L2). It ships to the
// browser: nothing of the server here.
import { z } from "zod"
import { idSchema, type Id } from "#/lib/ids.ts"
import { PageInput, pageSchema } from "#/lib/page.ts"
import { asKept, isReadable } from "#/lib/readable.ts"
import { contractBase } from "#/modules/foundation/contract"

export type LeadId = Id<"Lead">
const leadId = idSchema<"Lead">()

const LeadKind = z.enum(["business", "person"])
export type LeadKind = z.infer<typeof LeadKind>

const LeadStatus = z.enum([
  "new",
  "saved",
  "contacted",
  "talking",
  "won",
  "lost",
  "dismissed",
])
export type LeadStatus = z.infer<typeof LeadStatus>

const LeadView = z.enum(["new", "saved", "in-contact", "closed", "dismissed"])
export type LeadView = z.infer<typeof LeadView>

const Lead = z.object({
  leadId,
  kind: LeadKind,
  name: z.string(),
  /** http or https */
  website: z.string().nullable(),
  /** A slug, from the source. */
  category: z.string().nullable(),
  /** ISO 3166-1 alpha-2, in capitals. */
  country: z.string().nullable(),
  status: LeadStatus,
  contactedAt: z.date().nullable(),
  lastSeenAt: z.date(),
  createdAt: z.date(),
  version: z.int(),
})
export type Lead = z.infer<typeof Lead>

/** When a new one is forgotten, in its last 7 days. */
const leavesAt = z.date().nullable()

const LeadRow = Lead.omit({
  category: true,
  country: true,
  contactedAt: true,
}).extend({
  /** Its newest sighting. */
  newest: z.object({
    sourceName: z.string(),
    line: z.string().max(200).nullable(),
  }),
  /** Another lead may be the same one. */
  hasQuestion: z.boolean(),
  leavesAt,
})
export type LeadRow = z.infer<typeof LeadRow>

const LeadListInput = PageInput.extend({
  view: LeadView,
  /** Part of a name or a website. Never in an address: it can be a name. */
  search: z
    .string()
    .max(100)
    .transform((text) => text.normalize("NFC").replace(/\s+/g, " ").trim())
    .pipe(z.string().regex(/^[^\p{Cc}\p{Cs}]*$/u))
    .optional(),
  /** Any of its sightings is from there. */
  sourceId: z
    .string()
    .max(100)
    .regex(/^[a-z-]+\.[\w-]+$/)
    .optional(),
})
export type LeadListInput = z.output<typeof LeadListInput>

const LeadOverview = z.object({
  counts: z.record(LeadView, z.int().nonnegative()),
  /** To filter by. */
  sources: z.array(z.object({ sourceId: z.string(), name: z.string() })),
})
export type LeadOverview = z.infer<typeof LeadOverview>

/** What the page /leads brings with it (ADR 0017). */
export type FirstLeads = {
  view: LeadView
  /** Empty: of every source. */
  sourceId: string
  page: { items: LeadRow[]; nextCursor: string | null }
  overview: LeadOverview
  at: number
}

const Facts = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("place"),
    address: z.string().optional(),
    city: z.string().optional(),
    region: z.string().optional(),
    phone: z.string().optional(),
  }),
  z.object({ type: z.literal("post") }),
  z.object({
    type: z.literal("job"),
    pay: z.string().optional(),
    work: z.enum(["freelance", "contract", "temporary", "gig"]).optional(),
    isRemote: z.boolean().optional(),
  }),
  z.object({ type: z.literal("launch"), tagline: z.string().optional() }),
  z.object({ type: z.literal("by-hand") }),
])
export type Facts = z.infer<typeof Facts>

/** What a source said, cleaned (record/sighting.ts). Strangers wrote it. */
const SightingFields = z.object({
  /** The source's own id for it. */
  itemId: z.string(),
  /** When the source was read, not when this is called. */
  seenAt: z.date(),
  kind: LeadKind,
  name: z.string(),
  website: z.string().optional(),
  email: z.string().optional(),
  /** Who posted it. `network` and not the source: two sources can read one. */
  profile: z
    .object({
      network: z.string(),
      account: z.string(),
      name: z.string().optional(),
      url: z.string().optional(),
    })
    .optional(),
  country: z.string().optional(),
  category: z.string().optional(),
  title: z.string().optional(),
  text: z.string().optional(),
  /** Where to see it. */
  url: z.string().optional(),
  postedAt: z.date().optional(),
  facts: Facts,
})
export type SightingFields = z.infer<typeof SightingFields>

const StoredSighting = SightingFields.extend({
  sightingId: idSchema<"Sighting">(),
  sourceId: z.string(),
  createdAt: z.date(),
})
export type StoredSighting = z.infer<typeof StoredSighting>

const ShownSighting = StoredSighting.extend({ sourceName: z.string() })
export type ShownSighting = z.infer<typeof ShownSighting>

export type NoteId = Id<"Note">
const noteId = idSchema<"Note">()

/** As the owner wrote it, but for what Postgres can't keep. */
const NoteText = z
  .string()
  .transform(asKept)
  .pipe(
    z
      .string()
      .max(5000, "At most 5,000 characters.")
      .refine(isReadable, "Write something first.")
  )

const LeadNote = z.object({
  noteId,
  text: z.string(),
  version: z.int(),
  createdAt: z.date(),
  updatedAt: z.date(),
})
export type LeadNote = z.infer<typeof LeadNote>

/** Why two leads may be one, the surest first. */
export const QuestionReason = z.enum(["profile", "email", "website", "name"])
export type QuestionReason = z.infer<typeof QuestionReason>

/** Another lead, and what it shares with this one, the surest first. */
const SharedWith = z.object({
  other: LeadRow,
  because: z.array(QuestionReason).min(1),
})
export type SharedWith = z.infer<typeof SharedWith>

/** The lead's own page. */
const LeadPage = Lead.extend({
  /** The first page of them. */
  sightings: pageSchema(ShownSighting),
  /** All of them, the newest first. */
  notes: z.array(LeadNote),
  /** "Is this the same?" The surest first. */
  questions: z.array(SharedWith).max(5),
  /** The last one first. */
  joined: z.array(z.object({ leadId, name: z.string(), joinedAt: z.date() })),
  leavesAt,
})
export type LeadPage = z.infer<typeof LeadPage>

/** A line of its timeline. */
const LeadEvent = z.object({
  eventId: idSchema<"LeadEvent">(),
  type: z.string(),
  /** When it happened. */
  at: z.date(),
  createdAt: z.date(),
  title: z.string(),
  detail: z.string().nullable(),
  /** A page of the app. */
  url: z.string().nullable(),
})
export type LeadEvent = z.infer<typeof LeadEvent>

const Website = z.string().trim().min(1).max(2048)
const Name = z.string().trim().max(200).refine(isReadable)

/** One of the two at least. */
export const AddLead = z
  .object({
    /** Made when the form opens: a retry has the same one. */
    entryId: idSchema<"Entry">(),
    website: Website.optional(),
    name: Name.optional(),
    note: NoteText.optional(),
  })
  .refine(({ website, name }) => website !== undefined || name !== undefined, {
    path: ["website"],
    message: "Give a website or a name.",
  })

export const Added = z.discriminatedUnion("result", [
  z.object({
    result: z.enum(["added", "known", "was-dismissed"]),
    leadId,
  }),
  /** They asked for it: nothing was added. */
  z.object({ result: z.literal("deleted-on-request") }),
])
export type Added = z.infer<typeof Added>

/** The version it was changed from: anything newer is a CONFLICT. */
const expectedVersion = z.int().positive()

export const UpdateLead = z.object({
  leadId,
  /** Only what is to change. A website of null: it has none. */
  patch: z.object({
    name: Name.optional(),
    website: Website.nullable().optional(),
    kind: LeadKind.optional(),
  }),
  expectedVersion,
})

export const Updated = z.discriminatedUnion("result", [
  z.object({ result: z.literal("saved"), version: z.int().positive() }),
  /** By this lead: are the two one? */
  z.object({ result: z.literal("website-taken"), leadId }),
  /** Whose website it is asked to be deleted: nothing was changed. */
  z.object({ result: z.literal("deleted-on-request") }),
])
export type Updated = z.infer<typeof Updated>

const AlsoTheirs = z.object({
  /** The surest first, then the newest. */
  others: z.array(SharedWith).max(20),
  hasMore: z.boolean(),
})
export type AlsoTheirs = z.infer<typeof AlsoTheirs>

/** This module's procedures, under `leads`. */
export const leadsContract = {
  lead: {
    list: contractBase.input(LeadListInput).output(pageSchema(LeadRow)),
    overview: contractBase.output(LeadOverview),
    get: contractBase.input(z.object({ leadId })).output(LeadPage),
    /** Those after the first page. */
    sightings: contractBase
      .input(PageInput.extend({ leadId }))
      .output(pageSchema(ShownSighting)),
    timeline: contractBase
      .input(PageInput.extend({ leadId }))
      .output(pageSchema(LeadEvent)),
    add: contractBase.input(AddLead).output(Added),
    update: contractBase.input(UpdateLead).output(Updated),
    /** Any status, from the version the owner saw. */
    setStatus: contractBase
      .input(z.object({ leadId, status: LeadStatus, expectedVersion }))
      .output(z.object({ version: z.int().positive() })),
    /** To ask before `erase` on request: the other leads with an address, an
     *  account or a site of theirs. Each is deleted by itself. */
    alsoTheirs: contractBase.input(z.object({ leadId })).output(AlsoTheirs),
    /** For good, with those that were joined into it. When they asked for it
     *  nobody can bring them back. */
    erase: contractBase
      .input(z.object({ leadId, isByRequest: z.boolean() }))
      .output(z.object({ erased: z.boolean() })),
  },
  same: {
    /** They are one: the older one stays. */
    join: contractBase
      .input(z.object({ leadId, otherId: leadId }))
      .output(z.object({ leadId, version: z.int().positive() })),
    /** They were two after all. What came since stays with the one that
     *  stayed. */
    takeApart: contractBase
      .input(z.object({ joinedId: leadId }))
      .output(z.object({ changed: z.boolean() })),
    /** They are two. Never asked again. */
    refuse: contractBase
      .input(z.object({ leadId, otherId: leadId }))
      .output(z.object({ changed: z.boolean() })),
  },
  note: {
    /** Version 0 is a new one: the form makes its id. */
    save: contractBase
      .input(
        z.object({
          leadId,
          noteId,
          text: NoteText,
          expectedVersion: z.int().nonnegative(),
        })
      )
      .output(z.object({ version: z.int().positive() })),
    /** False brings it back, for a day. */
    remove: contractBase
      .input(z.object({ noteId, isRemoved: z.boolean() }))
      .output(z.object({ changed: z.boolean() })),
  },
}
