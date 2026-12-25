// Before a page with something typed in it closes or reloads, the browser
// asks. Not once the page is being replaced after you were asked already
// (update.ts, catchUp): there "stay" would keep the page and lose the text.
// A page is replaced once, so this never goes back.

let isGoing = false

/** The page is on its way out, whatever is in it. */
export const pageGoes = () => void (isGoing = true)

/** `stays`, as long as the page does. For useBlocker's enableBeforeUnload. */
export const unlessGoing = (stays: () => boolean) => () => !isGoing && stays()
