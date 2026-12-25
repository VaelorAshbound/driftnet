// The one way in for text from strangers (SPEC-leads L1). What can't be used
// is left out and the sighting stays; without a name, an id or a day there is
// nothing to keep.
import { type ModuleId, visible } from "#/modules/foundation"
import { isReadable } from "#/lib/readable"
import { z } from "zod"
import { linkOf, websiteOf } from "../identity/website.ts"
import type { LeadKind } from "../contract.ts"

/** A source, defined once by the module that reads it. */
export type Source = {
  id: `${ModuleId}.${string}`
  /** What the owner reads: "Hacker News". */
  name: string
}

export type Facts =
  | {
      type: "place"
      address?: string
      city?: string
      region?: string
      phone?: string
    }
  | { type: "post" }
  | {
      type: "job"
      pay?: string
      work?: "freelance" | "contract" | "temporary" | "gig"
      isRemote?: boolean
    }
  | { type: "launch"; tagline?: string }
  | { type: "by-hand" }

export type SightingFields = {
  /** The source's own id for it. */
  itemId: string
  /** When the source was read, not when this is called. */
  seenAt: Date
  kind: LeadKind
  name: string
  website?: string
  email?: string
  /** Who posted it. `network` and not the source: two sources can read one. */
  profile?: { network: string; account: string; name?: string; url?: string }
  country?: string
  category?: string
  title?: string
  text?: string
  /** Where to see it. */
  url?: string
  postedAt?: Date
  facts: Facts
}
/** Only `SightingInput.parse()` makes one: what wasn't checked doesn't
 *  compile. */
export type Sighting = SightingFields & z.$brand<"Sighting">

/** At most `max`, and no half of a character, which Postgres refuses. */
export const cut = (text: string, max: number) =>
  text.slice(0, max).replace(/\p{Cs}/gu, "")

const readable = z.string().refine(isReadable, "Nothing to read here.")

/** One line, as a name or a title is. */
const line = (max: number) =>
  z
    .string()
    .transform((text) =>
      cut(
        visible(text)
          .normalize("NFC")
          .replace(/[\p{Cc}\s]+/gu, " ")
          .trim(),
        max
      ).trim()
    )
    .pipe(readable)

const text = (max: number) =>
  z
    .string()
    .transform((given) =>
      cut(
        visible(given)
          .replace(/\r\n?/g, "\n")
          .replace(/(?![\n\t])\p{Cc}/gu, "")
          .trim(),
        max
      )
    )
    .pipe(readable)

/** An id as the source wrote it. Changed or cut it could be another's. */
const exact = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((id) => !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(id) && id === id.trim())

const link = (read: (text: string) => string | null) =>
  z.string().transform((given, ctx) => {
    const found = read(given)
    if (found) return found
    ctx.addIssue("This isn't a link.")
    return z.NEVER
  })

/** Never later than now, or a lead would stay for longer than it may. */
const day = z
  .date()
  .min(new Date(0))
  .transform((given) => new Date(Math.min(given.getTime(), Date.now())))

/** What can't be used is as if it wasn't there. */
const orNothing = <T extends z.ZodType>(schema: T) =>
  schema.optional().catch(undefined)

const slug = z
  .string()
  .max(100)
  .regex(/^[a-z\d]+(?:[-_][a-z\d]+)*$/)

const FactsInput = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("place"),
    address: orNothing(line(200)),
    city: orNothing(line(100)),
    region: orNothing(line(100)),
    phone: orNothing(line(50)),
  }),
  z.object({ type: z.literal("post") }),
  z.object({
    type: z.literal("job"),
    pay: orNothing(line(100)),
    work: orNothing(z.enum(["freelance", "contract", "temporary", "gig"])),
    isRemote: orNothing(z.boolean()),
  }),
  z.object({ type: z.literal("launch"), tagline: orNothing(line(300)) }),
  z.object({ type: z.literal("by-hand") }),
])

export const SightingInput = z
  .object({
    itemId: exact(200),
    seenAt: day,
    kind: z.enum(["business", "person"]),
    name: line(200),
    website: orNothing(link(websiteOf)),
    email: orNothing(z.string().trim().toLowerCase().max(254).pipe(z.email())),
    profile: orNothing(
      z.object({
        network: slug,
        account: exact(200),
        name: orNothing(line(200)),
        url: orNothing(link(linkOf)),
      })
    ),
    country: orNothing(
      z
        .string()
        .regex(/^[A-Za-z]{2}$/)
        .toUpperCase()
    ),
    category: orNothing(slug),
    title: orNothing(line(300)),
    text: orNothing(text(8000)),
    url: orNothing(link(linkOf)),
    postedAt: orNothing(day),
    facts: FactsInput,
  })
  .brand<"Sighting">()
