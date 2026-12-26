// What a lead's page says about what was found (DN-73). The sentence on top:
// what-we-know.ts.
import type { Facts, ShownSighting } from "../../contract"

/** One or two letters, in place of a face. */
export const initials = (name: string) =>
  (name.replace(/^\s*the\s+(?=\S)/i, "").match(/[\p{L}\p{N}]+/gu) ?? [])
    .slice(0, 2)
    .map((word) => String.fromCodePoint(word.codePointAt(0) ?? 0))
    .join("")
    .toUpperCase()

export const SHORT = 600
/** The start of a long post. Null: it isn't long. */
export function cut(text: string): string | null {
  if (text.length <= SHORT) return null
  const some = text.slice(0, SHORT)
  // Not half of a word, or of a character that takes two places.
  const start = /\s/.test(text.charAt(SHORT))
    ? some
    : some.replace(/(?<=\s)\S{1,40}$/, "").replace(/[\uD800-\uDBFF]$/, "")
  return `${start.trimEnd()}…`
}

const lineOf = (...parts: (string | false | undefined)[]) =>
  parts.filter(Boolean).join(" · ")

export function factsOf(facts: Facts): string {
  switch (facts.type) {
    case "place":
      return lineOf(facts.address, facts.city, facts.region, facts.phone)
    case "job": {
      const { work, pay, isRemote } = facts
      const kind = work && work.charAt(0).toUpperCase() + work.slice(1)
      return lineOf(kind, pay, isRemote && "Remote")
    }
    case "launch":
      return facts.tagline ?? ""
    default:
      return ""
  }
}

/** Only what a browser may open: it came from a stranger. */
export const webLink = (url: string | undefined) =>
  url && /^https?:\/\//.test(url) ? url : undefined

/** A page of ours, which another module named: never "//another.site". */
export const ourPage = (url: string | null) =>
  url && /^\/(?![/\\])/.test(url) ? url : undefined

/** You added it, and what you typed stands elsewhere: nobody wrote it. */
export const isShown = ({ facts, title, text }: ShownSighting) =>
  facts.type !== "by-hand" || Boolean(title || text)

/** The map wrote nothing. */
export const whatIsBelow = (sightings: readonly ShownSighting[]) =>
  sightings.length === 0 || sightings.some(({ title, text }) => title || text)
    ? "What they wrote"
    : "Where they were seen"

/** "1 more place", "2 more places". */
export const count = (many: number, one: string) =>
  `${many} ${one}${many === 1 ? "" : "s"}`
