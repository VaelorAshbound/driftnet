// Where focus goes when you move to another screen (docs/design/screens.md,
// Everywhere). A client navigation replaces the page without the browser
// noticing: without this, focus stays on the link, or is lost with it, and
// a screen reader says nothing.

/** An address, and its number in the history (the router's). */
type Place = { href: string; state: { __TSR_index: number } }
type Router = {
  subscribe(
    type: "onRendered",
    listener: (event: {
      fromLocation?: Place
      toLocation: Place
      pathChanged: boolean
    }) => void
  ): () => void
}
export type Focusable = {
  focus?: (options?: FocusOptions) => void
  /** Not in every browser. */
  checkVisibility?: () => boolean
}
type Page = { querySelector(selector: string): Focusable | null }

/** Its name when the top bar shows it (`data-screen-name`), else `<main>`,
 *  which that name labels. */
export function focusScreen(page: Page) {
  const screen =
    page.querySelector("[data-screen-name]") ?? page.querySelector("main")
  screen?.focus?.({ preventScroll: true })
}

/** Back from a page, its link: from there you go on where you were in a list
 *  (DN-40). Not the menu's, which is on every page. One that isn't shown (the
 *  More button, on a wide window) takes no focus. */
function linkTo({ href }: Place, page: Page) {
  const link = page.querySelector(`main a[href=${JSON.stringify(href)}]`)
  return link?.checkVisibility?.() === false ? null : link
}

/**
 * Once the new screen is on the page (`onRendered`, the router docs' event
 * for focus). Not on the first load. The router has set the scroll by then,
 * so focus leaves it alone.
 */
export function focusOnNavigation(router: Router, page: Page): () => void {
  return router.subscribe("onRendered", (event) => {
    const { fromLocation: from, toLocation: to, pathChanged } = event
    if (!from || !pathChanged) return
    const isBack = to.state.__TSR_index < from.state.__TSR_index
    const link = isBack && linkTo(from, page)
    if (link) link.focus?.({ preventScroll: true })
    else focusScreen(page)
  })
}

/**
 * The skip link, without its #main in the address: the browser's own hash
 * entry is one more step back, and the router knows no scroll for it, so
 * coming back would lose your place. The href works before hydration.
 */
export function skipToContent(
  click: { preventDefault(): void },
  page: Page = document
) {
  click.preventDefault()
  page.querySelector("main")?.focus?.()
}
