// What the leads screens ask, and get (SPEC-leads L2). It ships to the
// browser: nothing of the server here.
import { z } from "zod"
import { idSchema, type Id } from "#/lib/ids.ts"
import { PageInput, pageSchema } from "#/lib/page.ts"
import { isReadable } from "#/lib/readable.ts"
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

const LeadRow = z.object({
  leadId,
  kind: LeadKind,
  name: z.string(),
  /** http or https */
  website: z.string().nullable(),
  status: LeadStatus,
  lastSeenAt: z.date(),
  createdAt: z.date(),
  version: z.int(),
  /** Its newest sighting. */
  newest: z.object({
    sourceName: z.string(),
    line: z.string().max(200).nullable(),
  }),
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

/** One of the two at least. */
export const AddLead = z
  .object({
    /** Made when the form opens: a retry has the same one. */
    entryId: idSchema<"Entry">(),
    website: z.string().trim().min(1).max(2048).optional(),
    name: z.string().trim().max(200).refine(isReadable).optional(),
  })
  .refine(({ website, name }) => website !== undefined || name !== undefined, {
    path: ["website"],
    message: "Give a website or a name.",
  })

export const Added = z.object({
  result: z.enum(["added", "known", "was-dismissed"]),
  leadId,
})
export type Added = z.infer<typeof Added>

/** The version it was changed from: anything newer is a CONFLICT. */
const expectedVersion = z.int().positive()

/** This module's procedures, under `leads`. */
export const leadsContract = {
  lead: {
    list: contractBase.input(LeadListInput).output(pageSchema(LeadRow)),
    overview: contractBase.output(LeadOverview),
    add: contractBase.input(AddLead).output(Added),
    /** Any status, from the version the owner saw. */
    setStatus: contractBase
      .input(z.object({ leadId, status: LeadStatus, expectedVersion }))
      .output(z.object({ version: z.int().positive() })),
  },
}
