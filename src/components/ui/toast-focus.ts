// DN-13 T9 (accessibility audit of /dev/kit): what keyboard focus does
// around toasts. Base UI 1.9 gives focus back only to someone who came with
// F6, and keeps that place for good. toast.tsx calls these from its viewport.

export type Focusable = Element & HTMLOrSVGElement

type Ref<T> = { current: T | null }
type Inside = Pick<Node, "contains">
type Listens = Pick<Window, "addEventListener" | "removeEventListener">
type Page = Listens & {
  document: Pick<Document, "activeElement">
  innerHeight: number
}
type Toasts = Listens & Inside & Pick<ParentNode, "querySelector">

const FRONT_TOAST = "[data-slot=toast]:not([data-ending-style],[data-limited])"

function canFocus(target: Element): target is Focusable {
  return "focus" in target
}

/**
 * Notes where focus was before it entered the toasts, and sends F6 to the
 * front one. The F6 here listens first (capture) and keeps the key from Base
 * UI, whose own F6 makes Tab jump back to the place it was pressed from every
 * later toast. Returns what stops listening.
 */
function listen(page: Page, viewport: Toasts, cameFrom: Ref<Focusable>) {
  const onEnter = (event: FocusEvent) => {
    const from = event.relatedTarget as Element | null
    if (!from || viewport.contains(from)) return
    if (canFocus(from)) cameFrom.current = from
  }
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "F6") return
    event.preventDefault()
    event.stopPropagation()
    viewport.querySelector<HTMLElement>(FRONT_TOAST)?.focus()
  }
  viewport.addEventListener("focusin", onEnter)
  page.addEventListener("keydown", onKey, { capture: true })
  return () => {
    viewport.removeEventListener("focusin", onEnter)
    page.removeEventListener("keydown", onKey, { capture: true })
  }
}

/**
 * Focus still inside the toasts goes back to where it came from. An action
 * that moved focus itself (to a restored row) wins.
 */
function giveBack(page: Page, viewport: Toasts, cameFrom: Ref<Focusable>) {
  const back = cameFrom.current
  cameFrom.current = null
  const focused = page.document.activeElement
  if (!back || !focused || !viewport.contains(focused)) return
  // Only the keyboard's user is scrolled there; a tap stays where it is.
  back.focus({ preventScroll: !focused.matches(":focus-visible") })
}

/** Listens while toasts are open; gives focus back once the last one closes. */
export function tendFocus(
  open: boolean,
  page: Page,
  toasts: Ref<Toasts>,
  cameFrom: Ref<Focusable>
) {
  const viewport = toasts.current
  if (!viewport) return undefined
  if (open) return listen(page, viewport, cameFrom)
  giveBack(page, viewport, cameFrom)
  return undefined
}

/**
 * As the toast `front` arrives: the control the keyboard is on scrolls clear
 * of it, by the page's scroll-padding (--toast-room). One scrolled away
 * already stays there: a toast doesn't pull the page back.
 */
export function keepInView(front: string | undefined, page: Page) {
  const focused = page.document.activeElement
  if (!front || !focused?.matches(":focus-visible")) return
  const { top, bottom } = focused.getBoundingClientRect()
  if (bottom < 0 || top > page.innerHeight) return
  focused.scrollIntoView({ block: "nearest" })
}
