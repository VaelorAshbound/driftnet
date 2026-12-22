/** The weights the app draws (docs/design/tokens.md, Icons): regular, and
 *  filled for the place you're at. */
export const WEIGHTS = ["fill", "regular"]

/** One weight in a Phosphor icon's Map: its name, then its drawing. */
const ENTRY = /^ {2}\[\n {4}"([a-z]+)",\n[\s\S]*?^ {2}\],?\n/gm

/** A Phosphor icon's drawings without the weights nothing asks for. */
export function keepUsedWeights(code: string): string {
  const kept: string[] = []
  const smaller = code.replace(ENTRY, (entry, weight: string) => {
    if (!WEIGHTS.includes(weight)) return ""
    kept.push(weight)
    return entry
  })
  if (kept.toSorted().join() !== WEIGHTS.join())
    throw new Error(
      "A Phosphor icon file has a new shape: update scripts/lib/icon-weights.ts"
    )
  return smaller
}

/**
 * Vite plugin: every Phosphor icon carries six weights, which no bundler
 * can drop (they sit in one Map). Two are used, so the other four, most of
 * an icon's weight on the wire, are cut out of the build (DN-14).
 */
export function iconWeights() {
  return {
    name: "driftnet:icon-weights",
    transform: {
      filter: { id: /@phosphor-icons\/react\/dist\/defs\/\w+\.es\.js$/ },
      handler: (code: string) => ({ code: keepUsedWeights(code), map: null }),
    },
  }
}
