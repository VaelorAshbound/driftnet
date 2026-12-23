// DN-13 T9 (accessibility audit of /dev/kit): what toasts do to the page
// around them, its keyboard focus and its space. toast.tsx calls these from
// its viewport. Base UI 1.9 gives focus back only to someone who came with
// F6, and keeps that place for good.

import type { ToastObject } from "@base-ui/react/toast"

export type Focusable = Element & HTMLOrSVGElement

type Ref<T> = { current: T | null }
type Listens = Pick<Window, "addEventListener" | "removeEventListener">
type Page = Listens & Pick<Window, "document" | "innerHeight">
type Toasts = Listens & Pick<ParentNode & Node, "contains" | "querySelector">

const FRONT_TOAST = "[data-slot=toast]:not([data-ending-style])"
const CLOSING_TOAST = "[data-slot=toast][data-ending-style]"
/** Base UI's open sheets and dialogs. Its toasts have the role, not the state. */
const OPEN_MODAL = ":is([role=dialog],[role=alertdialog])[data-open]"
/** Not <main>: it is taller than the screen, and scrolling to it is a jump. */
const KEYBOARD_FOCUS = ":focus-visible:not(main)"

/** What the rules below need to know of Base UI's list, newest first. */
export function onScreen(toasts: readonly ToastObject<object>[]) {
  const isClosing = (item: { transitionStatus?: string | undefined }) =>
    item.transitionStatus === "ending"
  const resting = toasts.filter((item) => !isClosing(item) && !item.limited)
  const height = resting[0]?.height
  return {
    some: toasts.length > 0,
    closing: toasts
      .filter(isClosing)
      .map((item) => item.id)
      .join(),
    // The front one, and 0.75rem of each behind it (--peek, toast.tsx).
    stack: height
      ? `calc(${height}px + ${resting.length - 1} * 0.75rem)`
      : undefined,
  }
}

function canFocus(target: Element): target is Focusable {
  return "focus" in target
}

/**
 * Scrolls the control the keyboard is on clear of the toasts. One scrolled
 * away already stays there: a toast doesn't pull the page back.
 */
function clearOfToasts(focused: Element | null, page: Page) {
  if (!focused?.matches(KEYBOARD_FOCUS)) return
  const { top, bottom } = focused.getBoundingClientRect()
  if (bottom < 0 || top > page.innerHeight) return
  focused.scrollIntoView({ block: "nearest" })
}

/**
 * While there are toasts: notes where focus was before it entered them, and
 * sends F6 to the front one. The F6 here listens first (capture) and keeps
 * the key from Base UI, whose own F6 makes Tab jump back to the place it was
 * pressed from every later toast. A control that gets focus scrolls clear of
 * them: a closing sheet gives focus back without scrolling. Returns what
 * stops listening.
 */
export function watchFocus(
  some: boolean,
  page: Page,
  toasts: Ref<Toasts>,
  cameFrom: Ref<Focusable>
) {
  const viewport = toasts.current
  if (!some || !viewport) return undefined
  const onEnter = (event: FocusEvent) => {
    const from = event.relatedTarget as Element | null
    if (!from || viewport.contains(from)) return
    if (canFocus(from)) cameFrom.current = from
  }
  const onFocus = (event: FocusEvent) => {
    const focused = event.target as Element
    // A pressed one stays under the mouse.
    if (!focused.matches(":active")) clearOfToasts(focused, page)
  }
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "F6") return
    event.stopPropagation()
    // Ctrl+F6 and the like belong to the browser.
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
    event.preventDefault()
    viewport.querySelector<HTMLElement>(FRONT_TOAST)?.focus()
  }
  viewport.addEventListener("focusin", onEnter)
  page.addEventListener("focusin", onFocus)
  page.addEventListener("keydown", onKey, { capture: true })
  return () => {
    viewport.removeEventListener("focusin", onEnter)
    page.removeEventListener("focusin", onFocus)
    page.removeEventListener("keydown", onKey, { capture: true })
    cameFrom.current = null
  }
}

/**
 * As a toast closes: focus still inside it goes back to where it came from,
 * or when that place is gone (a dismissed row), or there was none (the app
 * has just opened), to the open sheet or dialog, else to the page's <main>:
 * never to a page hidden behind a sheet. An
 * action that moved focus itself wins, and so does Base UI, which moves the
 * keyboard on to the next toast when it can.
 */
export function giveBackFocus(
  { document }: Pick<Page, "document">,
  cameFrom: Ref<Focusable>
) {
  const focused = document.activeElement
  const back = cameFrom.current
  if (!focused?.closest(CLOSING_TOAST)) return
  cameFrom.current = null
  // Only the keyboard's user is scrolled there; a tap stays where it is.
  back?.focus({ preventScroll: !focused.matches(":focus-visible") })
  if (document.activeElement !== focused) return
  const modals = document.querySelectorAll<HTMLElement>(OPEN_MODAL)
  const place = [...modals].at(-1) ?? document.querySelector("main")
  if (!place) return
  place.tabIndex = -1
  place.focus({ preventScroll: true })
}

/**
 * Tells the page how high the resting toasts are, so --toast-room (app.css)
 * fits them, and scrolls the control the keyboard is on clear of them.
 */
export function makeRoom(stack: string | undefined, page: Page) {
  if (!stack) return undefined
  const { activeElement: focused, documentElement: root } = page.document
  root.style.setProperty("--toast-stack", stack)
  clearOfToasts(focused, page)
  return () => void root.style.removeProperty("--toast-stack")
}

/**
 * As a finger lands on a toast: which way it may be swiped off the screen,
 * by --side (toast.tsx). Not both ways: scrolling the page from a toast
 * would close it.
 */
export function onNearEdge(swipeTo: (edge: "up" | "down") => void) {
  return ({ currentTarget: toast }: { currentTarget: Element }) => {
    const side = getComputedStyle(toast).getPropertyValue("--side")
    swipeTo(side.trim() === "-1" ? "up" : "down")
  }
}
