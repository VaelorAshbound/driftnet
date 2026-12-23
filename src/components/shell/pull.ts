/** How far the finger goes, in px, until letting go is enough: Android's own
 *  distance. GIVE is how much the circle gives: it slows from the first
 *  pixel, and never gets further than two and a half times its way. */
const ENOUGH = 128
const GIVE = 190

/** The part of its way the circle has come: 0 away, 1 in its place. */
export const pulled = (finger: number) =>
  finger <= 0 ? 0 : (finger * (GIVE + ENOUGH)) / (ENOUGH * (GIVE + finger))

/**
 * Pulling the screen down brings the Refresh button (refresh-button.tsx), and
 * letting go far enough presses it: one way to refresh, for the finger and
 * the keyboard. A ref for the button; it listens on the frame around it, so
 * a sheet, a dialog or a toast, which sit outside it, never pull.
 *
 * The first move decides, as it does in the browser: down, from the very
 * top, with one finger, and it is ours until the finger lifts. Anything else
 * is left to the browser. Only that listener can hold up a scroll, so it is
 * there only while the page is at its top.
 */
export function pullToRefresh(
  circle: HTMLElement | null,
  page: Pick<
    typeof window,
    | "scrollY"
    | "visualViewport"
    | "getSelection"
    | "addEventListener"
    | "removeEventListener"
  > = window
) {
  const frame = circle?.parentElement
  if (!circle || !frame) return
  let start: { x: number; y: number } | null = null

  /** Nothing above to scroll to: in the page, in a zoomed view of it, or in
   *  a list of its own (the wide menu). */
  const atTop = (target: Element | null) => {
    if ((page.visualViewport?.pageTop ?? page.scrollY) > 0) return false
    for (let el = target; el && el !== frame; el = el.parentElement)
      if (el.scrollTop > 0) return false
    return true
  }
  const stop = () => {
    start = null
    circle.style.removeProperty("--pulled")
    circle.removeAttribute("data-pulling")
    circle.removeAttribute("data-armed")
  }
  const onStart = (event: TouchEvent) => {
    stop()
    const [finger, second] = event.touches
    const target = event.target as Element
    if (!finger || second || circle.ariaDisabled || !atTop(target)) return
    start = { x: finger.clientX, y: finger.clientY }
    // On what was touched: it hears the end even when the screen under the
    // finger was replaced meanwhile. Added again, they are still the same.
    target.addEventListener("touchend", onEnd)
    target.addEventListener("touchcancel", onEnd)
  }
  const onMove = (event: TouchEvent) => {
    const [finger] = event.touches
    if (!start || !finger) return
    const down = finger.clientY - start.y
    if (!circle.hasAttribute("data-pulling")) {
      const ours =
        event.cancelable &&
        down > Math.abs(finger.clientX - start.x) &&
        // Held first, the finger is selecting text.
        page.getSelection()?.type !== "Range"
      if (!ours) {
        start = null
        return
      }
      circle.setAttribute("data-pulling", "")
    }
    event.preventDefault()
    const part = pulled(down)
    circle.style.setProperty("--pulled", String(part))
    circle.toggleAttribute("data-armed", part >= 1)
  }
  const onEnd = ({ type }: Event) => {
    const enough = type === "touchend" && circle.hasAttribute("data-armed")
    stop()
    if (enough) circle.click()
  }
  const onScroll = () => {
    if (page.scrollY > 0) frame.removeEventListener("touchmove", onMove)
    else frame.addEventListener("touchmove", onMove, { passive: false })
  }

  frame.addEventListener("touchstart", onStart, { passive: true })
  page.addEventListener("scroll", onScroll, { passive: true })
  onScroll()
  // From here on the browser's own stays away (app.css).
  circle.setAttribute("data-ready", "")
  return () => {
    stop()
    frame.removeEventListener("touchstart", onStart)
    frame.removeEventListener("touchmove", onMove)
    page.removeEventListener("scroll", onScroll)
  }
}
