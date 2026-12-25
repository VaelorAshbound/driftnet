type Listen = (
  type: string,
  listener: (event: { target: unknown }) => void
) => void
type Bar = {
  offsetHeight: number
  querySelector(selector: string): unknown
  matches(selector: string): boolean
  animate(frames: PropertyIndexedKeyframes, options: object): unknown
  addEventListener: Listen
  removeEventListener: Listen
}
type Track = {
  querySelector(selector: "header"): Bar | null
  style: { height: string }
}
type Page = {
  scrollY: number
  matchMedia(query: string): { matches: boolean }
  scrollTo(options: ScrollToOptions): void
  ResizeObserver: new (changed: () => void) => {
    observe(bar: object, options: { box: "border-box" }): void
    disconnect(): void
  }
  addEventListener: Listen
  removeEventListener: Listen
}

/** --duration-base and --ease-out (app.css). */
const SETTLE = { duration: 200, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }

/**
 * The top bar leaves as you scroll down and comes back as you scroll up, by
 * exactly as much as the page moves. The browser does the moving: the bar
 * is sticky inside a track, so it follows the window until the track ends,
 * then scrolls away with the page. Only the track's height is written, and
 * only when you turn around: a style on every scroll event cost 17 to 26 ms
 * of paint (the DN-11 audit).
 *
 * When the scroll ends half way, the bar settles in or out. Nearer the top
 * than it is high, that is its own place at the top of the page: any further
 * in, it would cover what you scrolled to. Focus landing in it brings it back: focus never sits on something
 * scrolled away.
 */
export function followScroll(track: Track | null, page: Page = window) {
  const bar = track?.querySelector("header")
  if (!track || !bar) return

  /** Below this place on the page the bar no longer follows the window. */
  let stop = 0
  let last = 0
  /** Where the page is now; an elastic pull past its top isn't a scroll. */
  const now = () => Math.max(page.scrollY, 0)
  /** How far the bar is above the window's top edge: 0 is in full view. */
  const above = () => Math.min(Math.max(last - stop, 0), bar.offsetHeight)
  const stopAt = (place: number) => {
    stop = place
    track.style.height = `${place + bar.offsetHeight}px`
  }

  const onScroll = () => {
    const y = now()
    const gone = above()
    // Hidden (Today's, in the wide layout) it has no height: nothing to do.
    if (y < last && gone && gone === bar.offsetHeight) stopAt(last - gone)
    if (y > last && stop > last) stopAt(last)
    last = y
  }
  const onScrollEnd = () => {
    const height = bar.offsetHeight
    const from = above()
    if (from === 0 || from === height) return
    const nearest = from > height / 2 ? height : 0
    const to = last < height ? last : nearest
    if (from === to) return
    stopAt(last - to)
    if (page.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    bar.animate({ translate: [`0 ${to - from}px`, "0 0"] }, SETTLE)
  }
  // Reached by keyboard while out of view, the browser has just scrolled to
  // where the bar was: the page goes back, and the bar comes to it, at once.
  // In view until now, or on the page's name, which only the router focuses,
  // it was the router that moved the page: stay there.
  const onFocus = ({ target }: { target: unknown }) => {
    const byRouter = target === bar.querySelector("[data-screen-name]")
    if (above() && !byRouter) page.scrollTo({ top: last, behavior: "instant" })
    else last = now()
    if (stop < last) stopAt(last)
  }

  // Opened part of the way down (a reload), or with a new height (larger
  // text, or back from the wide layout): the bar shows. Near the top it is in
  // its own place, unless the focus is in it.
  const show = () => {
    last = now()
    if (!last || !bar.offsetHeight) return
    const isOwn = last < bar.offsetHeight && !bar.matches(":focus-within")
    stopAt(isOwn ? 0 : last)
  }

  show()
  const height = new page.ResizeObserver(show)
  height.observe(bar, { box: "border-box" })
  page.addEventListener("scroll", onScroll)
  page.addEventListener("scrollend", onScrollEnd)
  bar.addEventListener("focusin", onFocus)
  return () => {
    height.disconnect()
    page.removeEventListener("scroll", onScroll)
    page.removeEventListener("scrollend", onScrollEnd)
    bar.removeEventListener("focusin", onFocus)
  }
}
