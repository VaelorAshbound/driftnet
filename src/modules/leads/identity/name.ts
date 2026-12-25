/** What a board writes when it doesn't say who: these are many companies. */
const NOBODY = new Set([
  "client",
  "company",
  "company name",
  "hidden",
  "hiring company",
  "n a",
  "na",
  "none",
  "not available",
  "not provided",
  "not specified",
  "our client",
  "private",
  "private advertiser",
  "private client",
  "private employer",
  "self employed",
  "startup",
  "tbd",
  "unknown",
  "unknown employer",
  "unnamed",
  "various",
])

/** Nor with one of these in it. A real "Stealth Security" loses a join. */
const SECRET =
  /\b(?:anonyme|anonymous|confidentiel(?:le)?|confidential|(?:un)?disclosed|stealth)\b/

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
    .replace(/(\p{Script=Latin})[\u0300-\u036F]+/gu, "$1")
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replaceAll("&", " and ")
    .replaceAll("+", " plus ")
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
  const said = words.join(" ")
  if (!said || NOBODY.has(said) || SECRET.test(said)) return null
  if (words.length > 1 && words[0] === "the") words.shift()
  while (words.length > 1 && LEGAL_FORMS.has(words.at(-1) ?? "")) words.pop()
  const tidy = words.join(" ")
  return NOBODY.has(tidy) ? null : tidy
}
