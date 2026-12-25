// What is wrong with what is typed, in the words the page shows. The server
// checks again: these save you the round trip, and checks.test.ts makes sure
// that the two agree.
import { isTimeZone } from "#/lib/time-zone"
import {
  centsOf,
  type Draft,
  line,
  lines,
  type OfferDraft,
  offerOf,
} from "./draft"
import { type FieldSpec, type SectionId, sectionOf } from "./sections"

const AMOUNT = "Enter an amount, like 1,200."
const MOST_CENTS = 100_000_000
const isAmount = (cents: number) => cents >= 0 && cents <= MOST_CENTS
const DAYS = "Whole days, from 1 to 365."
const isDays = (days: number) => days >= 1 && days <= 365
const NAME_MAX = 80

const isWebAddress = (text: string) =>
  /^https?:\/\//i.test(text) && URL.canParse(text)

function signatureProblem(text: string): string | undefined {
  const { length } = text
  const count = text.split("\n").length
  if (count <= 3 && length <= 120) return undefined
  const now = `${count} ${count === 1 ? "line" : "lines"}, ${length} characters`
  return `Keep it to 3 lines and 120 characters (now ${now}).`
}

function problemOf(
  { type, max = Infinity, missing }: Partial<FieldSpec>,
  text: string
): string | undefined {
  if (type === "multiline") return signatureProblem(lines(text))
  const typed = line(text)
  if (!typed) return missing
  if (typed.length > max) return `Keep it to ${max} characters.`
  if (type === "url" && !isWebAddress(typed))
    return "Enter a full address, starting with https://"
  const cents = centsOf(typed)
  if (type === "money" && !(cents > 0 && isAmount(cents))) return AMOUNT
  if (type === "zone" && !isTimeZone(typed)) return missing
  return undefined
}

function offerProblems(draft: OfferDraft) {
  const { priceCents, days } = offerOf(draft)
  const from =
    priceCents.min > priceCents.max ? "“From” is more than “to”." : undefined
  const fromDays =
    days.min > days.max ? "More days than the upper end." : undefined
  return {
    name: problemOf(
      { max: NAME_MAX, missing: "Give the offer a name." },
      draft.name
    ),
    from: isAmount(priceCents.min) ? from : AMOUNT,
    to: isAmount(priceCents.max) ? undefined : AMOUNT,
    fromDays: isDays(days.min) ? fromDays : DAYS,
    toDays: isDays(days.max) ? undefined : DAYS,
  }
}

function hoursProblems({ fields }: Draft) {
  const { quietStart, quietEnd, sendStart = "", sendEnd = "" } = fields
  return {
    quietEnd:
      quietStart && quietStart === quietEnd
        ? "The same as “Quiet from”: that is no time at all."
        : undefined,
    sendEnd:
      sendStart && sendEnd && sendStart >= sendEnd
        ? "Pick a time after “Send from”."
        : undefined,
  }
}

/** They count up: one left out would move the later ones. */
const goalsProblems = ({ fields: { second, third } }: Draft) => ({
  second:
    line(third) && !line(second)
      ? "Enter this one before the third."
      : undefined,
})

/** What to change, by the name the form has for the field. */
export function problems(id: SectionId, draft: Draft): Record<string, string> {
  const found: Record<string, string> = {}
  const add = (prefix: string, texts: Record<string, string | undefined>) => {
    for (const [key, text] of Object.entries(texts))
      if (text) found[`${prefix}${key}`] = text
  }
  for (const spec of sectionOf(id)?.fields ?? [])
    add("fields.", {
      [spec.key]: problemOf(spec, draft.fields[spec.key] ?? ""),
    })
  if (id === "schedule") add("fields.", hoursProblems(draft))
  if (id === "goals") add("fields.", goalsProblems(draft))
  for (const [index, offer] of draft.offers.entries())
    if (!offer.isRemoved) add(`offers[${index}].`, offerProblems(offer))
  return found
}

const MOST_OFFERS = 30

/** One more would be refused. */
export const isFull = ({ offers }: Draft) =>
  offers.filter((one) => !one.isRemoved).length >= MOST_OFFERS

/** Minutes since midnight. */
function minuteOf(time = ""): number {
  const [hours = Number.NaN, minutes = Number.NaN] = time.split(":").map(Number)
  return hours * 60 + minutes
}

/** The hours in words, once all four are there. `overlaps`: some of the send
 *  window is quiet. */
export function hoursOf({ fields }: Draft) {
  const { quietStart, quietEnd, sendStart, sendEnd } = fields
  const quiet = minuteOf(quietStart)
  const awake = minuteOf(quietEnd)
  const from = minuteOf(sendStart)
  const until = minuteOf(sendEnd)
  if (Number.isNaN(quiet + awake + from + until) || quiet === awake) return null
  const isOvernight = awake < quiet
  return {
    text: `Quiet ${quietStart} to ${quietEnd}${isOvernight ? ", overnight" : ""}. Sending ${sendStart} to ${sendEnd}.`,
    // A night is quiet at both ends of the day.
    overlaps: isOvernight
      ? until > quiet || from < awake
      : until > quiet && from < awake,
  }
}
