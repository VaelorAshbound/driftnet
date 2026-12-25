/** What a board writes when it doesn't say who: these are many companies. */
const NOBODY = new Set([
  "anonymous",
  "company",
  "company confidential",
  "confidential",
  "confidential company",
  "hiring company",
  "n a",
  "na",
  "none",
  "private",
  "private company",
  "stealth",
  "stealth company",
  "stealth mode",
  "stealth mode startup",
  "stealth startup",
  "undisclosed",
  "unknown",
])

const LEGAL_FORMS = new Set(
  "co company corp corporation gmbh inc incorporated limited llc llp ltd plc pty".split(
    " "
  )
)

/** Two spellings of one name are equal in this form. Null when it names
 *  nobody. */
export function tidyName(name: string): string | null {
  const words = name
    .normalize("NFKD")
    // Accents of Latin letters only: in other scripts a mark is a letter.
    .replace(/[\u0300-\u036F]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replaceAll("&", " and ")
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
  const said = words.join(" ")
  if (!said || NOBODY.has(said)) return null
  if (words.length > 1 && words[0] === "the") words.shift()
  while (words.length > 1 && LEGAL_FORMS.has(words.at(-1) ?? "")) words.pop()
  const tidy = words.join(" ")
  return NOBODY.has(tidy) ? null : tidy
}
