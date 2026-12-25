// What is typed in a section, and what is stored of it. A form's fields are
// text while you type; the server keeps cents, numbers and yes or no (C2).
import type { Id } from "#/lib/ids"
import { isReadable } from "#/lib/readable"
import { uuidv7 } from "#/lib/uuidv7"
import type { Offer, SectionName, SectionValue } from "../../contract"
import { type SectionId, sectionOf } from "./sections"

type Fields = Record<string, string>
export type OfferDraft = {
  offerId: string
  name: string
  from: string
  to: string
  fromDays: string
  toDays: string
  /** Stays in sight, with Undo, until you save. */
  isRemoved: boolean
}
/** One shape for every section: `offers` fills only Offers. */
export type Draft = { fields: Fields; offers: OfferDraft[] }

/** What the server keeps of each section. */
export type Stored = { [S in SectionName]: SectionValue<S> } & {
  legal: { legalName: string }
}

export const newOffer = (): OfferDraft => ({
  offerId: uuidv7(),
  name: "",
  from: "",
  to: "",
  fromDays: "",
  toDays: "",
  isRemoved: false,
})

/** 120000 cents: "1,200". Cents only where there are some. */
export const dollars = (cents: number) =>
  (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  })

const MONEY = /^\$?\s*(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/

/** NaN when it is no amount. */
export function centsOf(text: string): number {
  const typed = text.trim()
  if (!MONEY.test(typed)) return Number.NaN
  return Math.round(Number(typed.replaceAll(/[$,\s]/g, "")) * 100)
}

const daysOf = (text: string) =>
  /^\d{1,4}$/.test(text.trim()) ? Number(text) : Number.NaN

/** Half a character, left of one that was cut. */
const HALF = /\p{Cs}/gu

/** Pasted text may bring tabs and other marks: no line of a mail has them.
 *  Nothing to see is nothing typed. */
export function line(text = "") {
  const clean = text
    .replaceAll(HALF, "\uFFFD")
    .replaceAll(/\p{Cc}/gu, " ")
    .trim()
  return isReadable(clean) ? clean : ""
}

export const lines = (text = "") =>
  text
    .replaceAll(HALF, "\uFFFD")
    .replaceAll("\r\n", "\n")
    .replaceAll(/[^\P{Cc}\n]/gu, " ")
    .trim()

const toFields: {
  [S in Exclude<SectionId, "offers">]: (value: Stored[S]) => Fields
} = {
  identity: (value) => value,
  legal: (value) => value,
  company: ({ postalAddress, isPastClient, ...rest }) => ({
    ...rest,
    ...postalAddress,
    isPastClient: isPastClient ? "yes" : "",
  }),
  goals: ({ monthlyTargetsCents }) => {
    const [first = "", second = "", third = ""] =
      monthlyTargetsCents.map(dollars)
    return { first, second, third }
  },
  schedule: ({ timeZone, quietHours, sendWindow }) => ({
    timeZone,
    quietStart: quietHours.start,
    quietEnd: quietHours.end,
    sendStart: sendWindow.start,
    sendEnd: sendWindow.end,
  }),
}

const toOffer = ({ offerId, name, priceCents, days }: Offer): OfferDraft => ({
  offerId,
  name,
  from: dollars(priceCents.min),
  to: dollars(priceCents.max),
  fromDays: String(days.min),
  toDays: String(days.max),
  isRemoved: false,
})

const blank = (id: SectionId): Fields =>
  Object.fromEntries(sectionOf(id)?.fields.map(({ key }) => [key, ""]) ?? [])

/** The section as its form shows it. Null: nothing was saved yet. */
export function draftOf<S extends SectionId>(
  id: S,
  value: Stored[S] | null
): Draft {
  if (!value) return { fields: blank(id), offers: [] }
  if (id === "offers") {
    const { items } = value as Stored["offers"]
    return { fields: {}, offers: items.map(toOffer) }
  }
  const convert = toFields[id as "legal"] as (value: unknown) => Fields
  return { fields: { ...blank(id), ...convert(value) }, offers: [] }
}

export const offerOf = (draft: OfferDraft): Offer => ({
  offerId: draft.offerId as Id<"Offer">,
  name: line(draft.name),
  priceCents: { min: centsOf(draft.from), max: centsOf(draft.to) },
  days: { min: daysOf(draft.fromDays), max: daysOf(draft.toDays) },
})

const toValue: { [S in SectionId]: (draft: Draft) => Stored[S] } = {
  identity: ({ fields }) => ({
    publicName: line(fields.publicName),
    brand: line(fields.brand),
    portfolioUrl: line(fields.portfolioUrl),
    teamUrl: line(fields.teamUrl),
    signature: lines(fields.signature),
  }),
  legal: ({ fields }) => ({ legalName: line(fields.legalName) }),
  company: ({ fields }) => ({
    registeredName: line(fields.registeredName),
    postalAddress: {
      street: line(fields.street),
      town: line(fields.town),
      postcode: line(fields.postcode),
      country: line(fields.country),
    },
    teamLine: line(fields.teamLine),
    isPastClient: fields.isPastClient === "yes",
  }),
  offers: ({ offers }) => ({
    items: offers.filter((one) => !one.isRemoved).map(offerOf),
  }),
  goals: ({ fields }) => ({
    monthlyTargetsCents: [fields.first, fields.second, fields.third]
      .map(line)
      .filter(Boolean)
      .map(centsOf),
  }),
  schedule: ({ fields }) => ({
    timeZone: line(fields.timeZone),
    quietHours: { start: line(fields.quietStart), end: line(fields.quietEnd) },
    sendWindow: { start: line(fields.sendStart), end: line(fields.sendEnd) },
  }),
}

/** What to store of a draft that has no problems (checks.ts). */
export const valueOf = <S extends SectionId>(id: S, draft: Draft): Stored[S] =>
  toValue[id](draft)
