/** The weights the app draws (docs/design/tokens.md, Icons): regular, and
 *  filled for the place you're at. */
export const WEIGHTS = ["fill", "regular"]

/** The icons of those places (src/components/shell/places.ts): the only ones
 *  that need their filled drawing. */
export const FILLED = [
  "Bell",
  "ChatCircle",
  "Coins",
  "Crosshair",
  "Devices",
  "Gear",
  "Handshake",
  "House",
  "List",
  "PaperPlaneTilt",
  "Stack",
]

/** One weight in a Phosphor icon's Map: its name, then its drawing. */
const ENTRY = /^ {2}\[\n {4}"([a-z]+)",\n[\s\S]*?^ {2}\],?\n/gm

/** A Phosphor icon's drawings without the weights nothing asks for. */
export function keepUsedWeights(code: string, used = WEIGHTS): string {
  const kept: string[] = []
  const smaller = code.replace(ENTRY, (entry, weight: string) => {
    if (WEIGHTS.includes(weight)) kept.push(weight)
    return used.includes(weight) ? entry : ""
  })
  if (kept.toSorted().join() !== WEIGHTS.join())
    throw new Error(
      "A Phosphor icon file has a new shape: update scripts/lib/icon-weights.ts"
    )
  return smaller
}

/**
 * Vite plugin: every Phosphor icon carries six weights, which no bundler
 * can drop (they sit in one Map). One is used, two for a place, so the
 * others, most of an icon's weight on the wire, are cut out of the build
 * (DN-14).
 */
export function iconWeights() {
  return {
    name: "driftnet:icon-weights",
    transform: {
      filter: { id: /@phosphor-icons\/react\/dist\/defs\/\w+\.es\.js$/ },
      handler(code: string, id: string) {
        const name = /(\w+)\.es\.js$/.exec(id)?.[1] ?? ""
        const used = FILLED.includes(name) ? WEIGHTS : ["regular"]
        return { code: keepUsedWeights(code, used), map: null }
      },
    },
  }
}
