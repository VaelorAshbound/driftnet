// Before a page with something typed in it closes or reloads, the browser
// asks. Not once the page is being replaced after you were asked already
// (update.ts, catchUp): there "stay" would keep the page and lose the text.

/** Still here after this, it was stopped on the way: it asks again. */
export const GONE_WITHIN = 10_000

let isGoing = false

/** The page is on its way out, whatever is in it. */
export function pageGoes() {
  isGoing = true
  setTimeout(() => (isGoing = false), GONE_WITHIN)
}

/** `stays`, as long as the page does. For useBlocker's enableBeforeUnload. */
export const unlessGoing = (stays: () => boolean) => () => !isGoing && stays()
