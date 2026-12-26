// "A bakery in Larkhaven, seen on the map, last 3 h ago." What a lead's
// fields say, as a sentence, without AI: it reads faster than six labels
// (the owner, 2026-12-26).
import type { LeadPage } from "../../contract"
import { ago } from "../list/words"

const countries = new Intl.DisplayNames("en", {
  type: "region",
  fallback: "none",
})
/** The Netherlands, the United States: those whose names are plurals, or
 *  say what kind of country it is. */
const WITH_THE = /^(United|Netherlands|Philippines|Bahamas|Maldives)|Islands$/

function countryOf(code: string | null): string | undefined {
  // Anything else throws.
  const name = code && /^[A-Z]{2}$/.test(code) ? countries.of(code) : undefined
  return name && WITH_THE.test(name) ? `the ${name}` : name
}

function cityOf({ sightings }: LeadPage): string | undefined {
  for (const { facts } of sightings.items)
    if (facts.type === "place" && facts.city) return facts.city
  return undefined
}

const lists = new Intl.ListFormat("en-GB", { type: "conjunction" })
const a = (word: string) => `${/^[aeiou]/i.test(word) ? "An" : "A"} ${word}`

export function whatWeKnow(lead: LeadPage, now: number): string {
  const { kind, category, country, lastSeenAt, sightings, website } = lead
  const seen = sightings.items
    .filter(({ facts }) => facts.type !== "by-hand")
    .map(({ sourceName }) => `on ${sourceName.replace(/^The /, "the ")}`)
  const place = cityOf(lead) ?? countryOf(country)
  if (seen.length === 0 && !category && !place)
    return website
      ? "You added this one by hand."
      : "You added this one by hand. Nothing else is known yet."
  const what = a(category?.replaceAll(/[-_]/g, " ") ?? kind)
  const who = place ? `${what} in ${place}` : what
  const at = ago(lastSeenAt, now)
  // From two weeks on it is a day.
  const last = /^\d+ [A-Z]/.test(at) ? `on ${at}` : at
  if (seen.length === 0) return `${who}, added by you ${last}.`
  const where = `${who}, seen ${lists.format(new Set(seen))}`
  return at === "just now" ? `${where} just now.` : `${where}, last ${last}.`
}
