/** The parts of `window` it uses. Safari has neither. */
type Page = {
  requestIdleCallback?: ((run: () => void) => number) | undefined
  cancelIdleCallback?: ((id: number) => void) | undefined
}

/** Where the browser can't say when it has nothing to do. */
const A_MOMENT = 1000

/** Runs it once the browser has nothing better to do. Returns what calls
 *  it off. */
export function whenIdle(run: () => void, page: Page = window): () => void {
  if (!page.requestIdleCallback) {
    const timer = setTimeout(run, A_MOMENT)
    return () => clearTimeout(timer)
  }
  const id = page.requestIdleCallback(run)
  return () => page.cancelIdleCallback?.(id)
}
