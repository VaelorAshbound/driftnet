// What the pages say about a section.
import type { Offer } from "../../contract"
import { dollars, type Draft, type Stored } from "./draft"
import { type SectionId, sectionOf } from "./sections"

const count = (many: number, one: string) =>
  `${many} ${one}${many === 1 ? "" : "s"}`

const lowest = (items: Offer[]) =>
  Math.min(...items.map(({ priceCents }) => priceCents.min))

const summaries: {
  [S in SectionId]: (value: Stored[S]) => string | null
} = {
  identity: ({ publicName, brand }) => `${publicName} · ${brand}`,
  // Not the name itself: this list may end up in a screenshot.
  legal: () => "Only in proposals, contracts and invoices.",
  company: ({ registeredName, postalAddress: { town } }) =>
    `${registeredName} · ${town}`,
  offers: ({ items }) =>
    items.length === 0
      ? null
      : `${count(items.length, "offer")}, from $${dollars(lowest(items))}`,
  goals: ({ monthlyTargetsCents }) => {
    const goals = monthlyTargetsCents.map((cents) => `$${dollars(cents)}`)
    return `${goals.join(" · ")} a month`
  },
  schedule: ({ timeZone, quietHours: { start, end } }) =>
    `${timeZone} · quiet ${start} to ${end}`,
}

/** In one line, for the list. Null: it isn't set. */
export const summary = <S extends SectionId>(id: S, value: Stored[S] | null) =>
  value && summaries[id](value)

export type Difference = { label: string; theirs: string; mine: string }

const kept = ({ offers }: Draft) => offers.filter((one) => !one.isRemoved)

function offerIn(draft: Draft, offerId: string): string {
  const offer = kept(draft).find((one) => one.offerId === offerId)
  if (!offer) return "Not there"
  const { name, from, to, fromDays, toDays } = offer
  return `${name || "No name"}: ${price(from)} to ${price(to)}, ${fromDays} to ${toDays} days`
}

/** As typed, which may be with the sign. */
const price = (typed: string) => `$${typed.replace("$", "").trim()}`

function offerDifferences(theirs: Draft, mine: Draft): Difference[] {
  const all = [...kept(theirs), ...kept(mine)]
  const nameOf = new Map(
    all.toReversed().map(({ offerId, name }) => [offerId, name || "New offer"])
  )
  const changed = [...new Set(all.map((one) => one.offerId))]
    .map((offerId) => ({
      label: nameOf.get(offerId) ?? "",
      theirs: offerIn(theirs, offerId),
      mine: offerIn(mine, offerId),
    }))
    .filter((row) => row.theirs !== row.mine)
  // Of those that both have.
  const order = (draft: Draft, other: Draft) =>
    kept(draft).filter(({ offerId }) =>
      kept(other).some((one) => one.offerId === offerId)
    )
  const [there, here] = [order(theirs, mine), order(mine, theirs)]
  const names = (offers: Draft["offers"]) =>
    offers.map(({ name }) => name || "No name").join(", ")
  if (there.some(({ offerId }, at) => here[at]?.offerId !== offerId))
    changed.push({ label: "Order", theirs: names(there), mine: names(here) })
  return changed
}

/** Only what isn't the same, for "changed on another device". */
export function differences(
  id: SectionId,
  theirs: Draft,
  mine: Draft
): Difference[] {
  if (id === "offers") return offerDifferences(theirs, mine)
  const fields = sectionOf(id)?.fields ?? []
  return fields
    .map(({ key, label, type }) => {
      const shown = (draft: Draft) => {
        const text = draft.fields[key] ?? ""
        if (type === "switch") return text ? "On" : "Off"
        return text || "Empty"
      }
      return { label, theirs: shown(theirs), mine: shown(mine) }
    })
    .filter((row) => row.theirs !== row.mine)
}
