// "Loading jobs", for a screen reader. A live region is read when its words
// change, not when it comes with words in it, and a screen you go to brings
// its status line with the words already there. So the shell has a region
// that was there before (LoadingSays, src/components/shell), and it says
// them (DN-55). What the line says later, it says itself.

/** Long enough for the screen's name to be read first, and to say nothing
 *  about what is there at once. */
export const LOADING_SAYS_AFTER = 400

let words = ""
const listeners = new Set<() => void>()

function say(next: string) {
  if (words === next) return
  words = next
  for (const tell of listeners) tell()
}

export const loadingSays = {
  words: () => words,
  subscribe: (tell: () => void) => {
    listeners.add(tell)
    return () => void listeners.delete(tell)
  },
}

/** Says the words a status line came with, if it still has them in a moment,
 *  and only if something is loading. `came`: true until they change. */
export function sayLoading(line: string, came: { current: boolean }) {
  if (!came.current || !line.startsWith("Loading")) {
    came.current = false
    return
  }
  const timer = setTimeout(() => say(line), LOADING_SAYS_AFTER)
  return () => {
    came.current = false
    clearTimeout(timer)
    // Another line may still be loading, and has the last word.
    if (words === line) say("")
  }
}
