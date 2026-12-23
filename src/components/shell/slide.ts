import type { HistoryState } from "@tanstack/react-router"
import { TABS } from "./places"

// Going deeper slides, as in Instagram (the owner, DN-14; docs/adr/0004):
// the new screen comes in from the right over the old one, which gives way
// by a tenth. Going back plays it the other way. The pages themselves move,
// not pictures of them (a view transition): glass in a picture has nothing
// behind it to blur. Neither fades nor is clipped with clip-path, which
// would do the same to the glass.

/** Beside the wide menu (from 1024px), which shows where you are, or with
 *  reduced motion, a screen just changes. */
const SLIDES = "(width < 64rem) and (prefers-reduced-motion: no-preference)"

/** --duration-slow and --duration-move with --ease-drawer (app.css): in as
 *  a sheet does, and out faster. */
export const EASE = "cubic-bezier(0.32, 0.72, 0, 1)"
const IN = { duration: 450, easing: EASE }
const OUT = { duration: 300, easing: EASE }

/** How much of the way the screen underneath moves. */
const GIVES_WAY = 0.1

/** Whether a page is somewhere under another: Jobs under More under Today.
 *  A tab is under nothing. */
export function isUnder(page: string, other: string): boolean {
  if (TABS.some((tab) => tab.to === page)) return false
  const up = page.slice(0, page.lastIndexOf("/")) || "/"
  return up === other || isUnder(up, other)
}

/** A place in the history, as the router keeps it. null: a #hash typed by
 *  hand, which only the browser saw. */
type Place = (HistoryState & { __TSR_index: number }) | null

/** Whether the tab bar made the step between two places. The later one keeps
 *  it (tab-bar.tsx), so going back over it is the same. */
const isByTab = (from: Place, to: Place) =>
  ((to?.__TSR_index ?? 0) < (from?.__TSR_index ?? 0) ? from : to)?.tab === true

/** The slide that starts when the next screen is on the page. */
let leaving: ((next: HTMLElement) => void) | undefined

/** Runs `then` in the commit that puts the next screen on the page: what
 *  stood in for it can go without being seen twice, or missed. */
export function whenNextArrives(then: () => void) {
  leaving = () => {
    leaving = undefined
    then()
  }
}

/**
 * A ref for the box around a screen's `<main>` (screen.tsx). React takes the
 * old screen away and puts the new one in within one commit: just before,
 * the old one is copied; just after, both move. A second move while one is
 * under way starts over from the screen it left.
 */
export function slideScreen(screen: HTMLElement | null, page = window) {
  if (!screen) return
  const { pathname } = page.location
  const place: Place = page.history.state
  // Safari's own swipe back has already slid the page. "navigate" comes
  // before every move; on "popstate" the router, which listens first, has
  // the new screen drawn by the time another listener hears of it.
  let seen = false
  const onNavigate = (event: NavigateEvent) => {
    seen = event.hasUAVisualTransition
  }
  page.navigation?.addEventListener("navigate", onNavigate)
  leaving?.(screen)

  return () => {
    page.navigation?.removeEventListener("navigate", onNavigate)
    // The address is the new screen's by now.
    const to = page.location.pathname
    const deeper = isUnder(to, pathname)
    if (seen || !(deeper || isUnder(pathname, to))) return
    if (isByTab(place, page.history.state)) return
    if (!page.matchMedia(SLIDES).matches) return
    const old = page.document.importNode(screen, true)
    const { scrollY } = page
    leaving = (next) => slide(old, scrollY, next, deeper, page)
    // For this commit only: the next page may be one without a screen.
    queueMicrotask(() => (leaving = undefined))
  }
}

/**
 * The old screen sits in a window of its own (`layer`), scrolled to where it
 * was; the new one in its box. The one underneath is cut where the one on
 * top begins: its window moves with that edge, and it moves the other way
 * inside, all but a tenth.
 */
function slide(
  old: HTMLElement,
  scrolled: number,
  next: HTMLElement,
  deeper: boolean,
  { document }: Window
) {
  const layer = document.createElement("div")
  layer.dataset.slot = "leaving"
  layer.className = "pointer-events-none fixed inset-0 z-5 overflow-hidden"
  // Only to look at: nothing in it is found, focused, tapped or read out.
  layer.inert = true
  layer.ariaHidden = "true"
  for (const part of old.querySelectorAll("[id], [data-screen-name]")) {
    part.removeAttribute("id")
    part.removeAttribute("data-screen-name")
  }
  document.querySelector("[data-slot=leaving]")?.remove()
  layer.appendChild(old)
  document.body.appendChild(layer)
  layer.scrollTop = scrolled

  const width = next.offsetWidth
  const rest = width * (1 - GIVES_WAY)
  const main = next.firstElementChild
  const way = deeper ? IN : OUT
  const move = (part: Element | null, from: number, to: number) =>
    part?.animate({ translate: [`${from}px`, `${to}px`] }, way)
  if (deeper) {
    move(old, 0, rest)
    move(main, width, 0)
  } else {
    move(next, -width, 0)
    move(main, rest, 0)
  }
  const gone = move(layer, 0, deeper ? -width : width)?.finished
  // Taken away early, by the next slide, it is cancelled: as good.
  const remove = () => layer.remove()
  gone?.then(remove, remove)
}
