type Click = Pick<
  MouseEvent,
  "altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "preventDefault"
> & { currentTarget: { getAttribute(name: string): string | null } }
type Page = {
  matchMedia(query: string): { matches: boolean }
  scrollTo(options: ScrollToOptions): void
}

/**
 * Tapping the tab you're on goes back to its top, as phone apps do. The
 * router doesn't see that tap: it would put the scroll back where it was
 * (scrollRestoration keeps one place per history entry).
 */
export function toTop(click: Click, page: Page = window) {
  if (click.currentTarget.getAttribute("aria-current") !== "page") return
  if (click.altKey || click.ctrlKey || click.metaKey || click.shiftKey) return
  click.preventDefault()
  const reduced = page.matchMedia("(prefers-reduced-motion: reduce)").matches
  page.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" })
}
