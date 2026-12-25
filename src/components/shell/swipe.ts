import { TABS } from "./places"
import { EASE, whenNextArrives } from "./slide"

export type Tab = (typeof TABS)[number]

/** A flick, however short: this fast in px per ms, and further than a
 *  twitch. Android's own numbers for swiping between pages (ViewPager2). */
const FLICK = 0.4
const TWITCH = 10

/** Only the finger's last 100 ms say how fast it let go. */
const RECENT = 100

/** What a finger's move of `x` gives where there is no page to go to. */
export const resist = (x: number, width: number) =>
  (0.55 * x * width) / (width + 0.55 * Math.abs(x))

/** Which page lands when the finger lifts: the next (1), the one before
 *  (-1) or this one (0). `x` is how far this one was moved. */
export function lands(x: number, speed: number, width: number) {
  const side = x < 0 ? 1 : -1
  if (Math.abs(speed) >= FLICK)
    return speed * side < 0 && Math.abs(x) > TWITCH ? side : 0
  return Math.abs(x) > width / 2 ? side : 0
}

/** How long the rest of the way takes, in ms. EASE sets off at 2.25 times
 *  its average speed: this long, that is the finger's own. */
export const lasts = (rest: number, speed: number) =>
  speed ? Math.min(300, Math.max(150, (2.25 * rest) / Math.abs(speed))) : 300

/** The tabs a swipe can go to from this address. */
export function tabsBeside(path: string): Tab[] {
  const here = TABS.findIndex(({ to }) => to === path)
  return TABS.filter((_, at) => here >= 0 && Math.abs(at - here) === 1)
}

export type Hands = {
  /** A finger came down beside this tab: gets its code, should it swipe.
   *  Mostly it is here already (tab-swipe.tsx, useTabsBeside). */
  fetch: (tab: Tab) => void
  /** Puts a tab's screen in the layer beside this one; none empties it. */
  show: (tab?: Tab) => void
  /** Opens it, as a tap on it does: done once its screen is on the page. */
  open: (tab: Tab) => Promise<void>
}

/** The pages, from the finger's first step sideways until they rest. */
type Swipe = {
  index: number
  main: HTMLElement
  lens: HTMLElement
  /** Where the finger would be with this page in its place. */
  origin: number
  /** How far this page is from there: less than 0 is to the left. */
  x: number
  beside?: Tab | undefined
  trail: { x: number; at: number }[]
  /** The rest of the way, once the finger has let go. */
  rest: Animation[]
  landing: boolean
}

/**
 * Swiping between the five tabs, as in Instagram (the owner, DN-14;
 * docs/adr/0005): the page follows the finger, the next one comes in beside
 * it, in `layer` (tab-swipe.tsx), and the tab bar's lens goes along. This
 * page stays on the app until the next has landed, so a swipe that goes
 * back has lost nothing of it. Then the router opens the tab, as for a tap.
 *
 * The first move decides, as in pull.ts, which takes the other half: up and
 * down is the browser's (app.css, touch-action), sideways is ours, and kept
 * from the browser, which would make a fling of it and miss the next tap.
 * It listens on the frame: a sheet, a dialog or a toast sits outside it.
 */
export function swipeTabs(
  layer: HTMLElement | null,
  { fetch, show, open }: Hands,
  page = window
) {
  const frame = layer?.parentElement
  if (!layer || !frame) return
  /** Where the one finger came down; `ours` until it lifts. */
  let start: { x: number; y: number } | null = null
  let ours = false
  let swipe: Swipe | null = null
  /** The next tab has landed, and its real screen is on its way. */
  let opening = false

  /** Which tab this is: -1 on a deeper page. */
  const here = () => TABS.findIndex(({ to }) => to === page.location.pathname)

  /** Whether something from `target` up takes a finger sideways itself. */
  const isTaken = (target: Element | null) => {
    for (let el = target; el && el !== frame; el = el.parentElement) {
      const { overflowX, touchAction } = page.getComputedStyle(el)
      const isWide = el.scrollWidth > el.clientWidth
      if (isWide && /auto|scroll/.test(overflowX)) return true
      if (touchAction === "none") return true
      if (el.matches("input, textarea, [contenteditable]")) return true
    }
    return false
  }

  const isOurs = (target: Element, dx: number, dy: number) =>
    Math.abs(dx) > Math.abs(dy) &&
    here() >= 0 &&
    page.matchMedia("(width < 64rem)").matches &&
    // Held first, the finger is selecting text.
    page.getSelection()?.type !== "Range" &&
    !isTaken(target)

  /** Takes hold of the page: in its place, or on its way back there. */
  const take = (x: number, dx: number): Swipe | null => {
    const main = frame.querySelector("main")
    const lens = frame.querySelector<HTMLElement>("[data-slot=tab-lens]")
    if (!main || !lens) return null
    // In its place it is a pixel off: that says which page is beside it.
    const from = swipe
      ? parseFloat(page.getComputedStyle(main).translate)
      : Math.sign(dx)
    for (const move of swipe?.rest ?? []) move.cancel()
    main.style.setProperty("will-change", "translate")
    lens.style.setProperty("transition", "none")
    return {
      index: here(),
      main,
      lens,
      origin: x - from,
      x: from,
      beside: swipe?.beside,
      trail: [],
      rest: [],
      landing: false,
    }
  }

  const place = (pages: Swipe, x: number) => {
    const { index, main, lens } = pages
    const width = page.innerWidth
    const side = x < 0 ? 1 : -1
    const beside = TABS[index + side]
    if (beside !== pages.beside) show((pages.beside = beside))
    layer.hidden = !beside
    pages.x = beside ? Math.max(-width, Math.min(width, x)) : resist(x, width)
    main.style.setProperty("translate", `${pages.x}px`)
    layer.style.setProperty("translate", `${pages.x + side * width}px`)
    const at = beside ? index - pages.x / width : index
    lens.style.setProperty("--at", String(at))
  }

  /** As if there had been no finger. */
  const clear = () => {
    opening = false
    if (!swipe) return
    // Now, not with React's next render: a frame could come in between.
    layer.hidden = true
    for (const move of swipe.rest) move.cancel()
    for (const { style } of [swipe.main, swipe.lens, layer])
      for (const name of ["translate", "will-change", "--at", "transition"])
        style.removeProperty(name)
    swipe = null
    show()
  }

  /** The rest of the way: to the next tab, or back when it was too short
   *  or (`at` is null) called off. */
  const letGo = (pages: Swipe, at: number | null) => {
    if (!pages.main.isConnected) return clear()
    const { index, main, lens, x, beside, trail } = pages
    const width = page.innerWidth
    const last = trail.at(-1)
    const first = trail.find((spot) => at !== null && at - spot.at < RECENT)
    const time = first && last ? last.at - first.at : 0
    const speed = first && last && time ? (last.x - first.x) / time : 0
    const wanted = at !== null && beside ? lands(x, speed, width) : 0
    // Its screen hasn't arrived: this one waits for it in its place.
    const side = layer.childElementCount ? wanted : 0
    const end = side ? -side * width : 0
    const still = page.matchMedia("(prefers-reduced-motion: reduce)").matches
    const duration = still ? 0 : lasts(Math.abs(end - x), speed)
    const move = (part: HTMLElement, by: number) =>
      part.animate(
        { translate: [`${x + by}px`, `${end + by}px`] },
        { duration, easing: EASE, fill: "forwards" }
      )
    lens.style.setProperty("transition", `clip-path ${duration}ms ${EASE}`)
    lens.style.setProperty("--at", String(index + side))
    const leaves = move(main, 0)
    pages.rest = [leaves, move(layer, x < 0 ? width : -width)]
    pages.landing = side !== 0
    const landed = () => {
      // A tab tapped meanwhile has the address before it has its screen.
      const isHere = main.isConnected && here() === index
      if (!isHere || !side) clear()
      if (!isHere || !beside || !wanted) return
      opening = side !== 0
      if (opening) whenNextArrives(() => (layer.hidden = true))
      const done = () => {
        if (swipe === pages) clear()
      }
      open(beside).then(done, done)
    }
    // Taken hold of again, it is cancelled: nothing has landed.
    leaves.finished.then(landed, () => null)
  }

  /** The finger is gone, or (`at` is null) no longer the only one. */
  const lift = (at: number | null) => {
    if (ours && swipe && !swipe.rest.length) letGo(swipe, at)
    start = null
    ours = false
  }
  const onStart = (event: TouchEvent) => {
    const [finger, second] = event.touches
    lift(null)
    if (swipe && !swipe.main.isConnected) clear()
    if (!finger || second) return
    // A tab still landing is there at once: the next swipe starts from it.
    if (swipe?.landing) for (const move of swipe.rest) move.finish()
    start = { x: finger.clientX, y: finger.clientY }
    for (const tab of tabsBeside(page.location.pathname)) fetch(tab)
    // On what was touched, which may go before the finger does (pull.ts).
    const target = event.target as Element
    target.addEventListener("touchmove", onMove, { passive: false })
    target.addEventListener("touchend", onEnd)
    target.addEventListener("touchcancel", onEnd)
  }
  const onMove = (event: Event) => {
    const [finger] = (event as TouchEvent).touches
    if (swipe && !swipe.main.isConnected) {
      // The tab it opened is there, and the finger goes on from that one.
      // Any other page is not the one it took hold of.
      if (!opening) start = null
      clear()
    }
    if (!start || !finger) return
    const dx = finger.clientX - start.x
    const dy = finger.clientY - start.y
    ours ||= isOurs(event.target as Element, dx, dy)
    if (!ours) start = null
    if (!ours) return
    if (event.cancelable) event.preventDefault()
    if (opening) return
    if (!swipe || swipe.rest.length) swipe = take(finger.clientX, dx)
    if (!swipe) return
    swipe.trail.push({ x: finger.clientX, at: event.timeStamp })
    place(swipe, finger.clientX - swipe.origin)
  }
  const onEnd = ({ type, timeStamp }: Event) =>
    lift(type === "touchend" ? timeStamp : null)

  frame.addEventListener("touchstart", onStart, { passive: true })
  return () => {
    frame.removeEventListener("touchstart", onStart)
    start = null
    ours = false
    clear()
  }
}
