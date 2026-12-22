// Where focus goes when you move to another screen (docs/design/screens.md,
// Everywhere). A client navigation replaces the page without the browser
// noticing: without this, focus stays on the link, or is lost with it, and
// a screen reader says nothing.

type Router = {
  subscribe(
    type: "onRendered",
    listener: (event: { fromLocation?: unknown; pathChanged: boolean }) => void
  ): () => void
}
type Page = {
  querySelector(
    selector: string
  ): { focus?: (options?: FocusOptions) => void } | null
}

/**
 * Once the new screen is on the page (`onRendered`, the router docs' event
 * for focus): its name when the top bar shows it (`data-screen-name`), else
 * `<main>`, which that name labels. Not on the first load. The router has
 * set the scroll by then, so focus leaves it alone.
 */
export function focusOnNavigation(router: Router, page: Page): () => void {
  return router.subscribe("onRendered", ({ fromLocation, pathChanged }) => {
    if (!fromLocation || !pathChanged) return
    const screen =
      page.querySelector("[data-screen-name]") ?? page.querySelector("main")
    screen?.focus?.({ preventScroll: true })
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
