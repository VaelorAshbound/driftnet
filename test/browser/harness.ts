import axe from "axe-core"
import type { ReactNode } from "react"
import { flushSync } from "react-dom"
import { createRoot, type Root } from "react-dom/client"
import { page, userEvent } from "vite-plus/test/browser"
import { wallpaperUrl } from "#/lib/wallpaper"

// DN-13 T3: the checks every kit component goes through (tokens.md,
// Contrast). axeBoth runs axe in both themes; worstContrast measures text
// against every pixel drawn under it, which axe can't do on glass (it
// ignores backdrop-filter and the wallpaper).

export type ThemeName = "light" | "dark"

/** Puts the page in one theme, as src/lib/theme.ts does, and waits. */
export async function inTheme(theme: ThemeName) {
  const root = document.documentElement.classList
  root.toggle("dark", theme === "dark")
  root.toggle("light", theme === "light")
  await settled()
}

let root: Root | undefined

/** A fresh <main> (axe expects content in a landmark); the last one goes. */
function freshMain(): HTMLElement {
  root?.unmount()
  root = undefined
  document.querySelector("main[data-harness]")?.remove()
  const main = document.createElement("main")
  main.dataset.harness = ""
  document.body.appendChild(main)
  return main
}

function firstChild(main: HTMLElement, what: string): HTMLElement {
  const first = main.firstElementChild
  if (!(first instanceof HTMLElement)) throw new Error(`nothing drawn: ${what}`)
  return first
}

/** Adds markup to a fresh <main> and returns its first element. */
export function mount(html: string): HTMLElement {
  const main = freshMain()
  // Read by a parser of its own: a script in it would never run.
  const page = `<!doctype html><body>${html}`
  const { body } = new DOMParser().parseFromString(page, "text/html")
  while (body.firstChild) main.appendChild(body.firstChild)
  return firstChild(main, html)
}

/** Renders React into a fresh <main> and returns its first element. */
export function render(node: ReactNode): HTMLElement {
  const main = freshMain()
  const next = createRoot(main)
  root = next
  flushSync(() => next.render(node))
  return firstChild(main, "React tree")
}

/** The element shadcn marks `data-slot="<name>"`: `el` itself or inside it. */
export function slot(el: HTMLElement, name: string): HTMLElement {
  const selector = `[data-slot="${name}"]`
  const found = el.matches(selector)
    ? el
    : el.querySelector<HTMLElement>(selector)
  if (!found) throw new Error(`no ${name} drawn`)
  return found
}

/**
 * What a colour class resolves to in the current theme, read from a
 * throwaway element: compare a component's computed colour with a token.
 */
export function tokenColour(
  className: string,
  property: "color" | "backgroundColor"
): string {
  const probe = document.createElement("div")
  probe.className = className
  document.body.appendChild(probe)
  const value = getComputedStyle(probe)[property]
  probe.remove()
  return value
}

/** How many lines the text inside `el` takes (icons beside it don't count). */
export function lineCount(el: Element): number {
  const tops = new Set<number>()
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    for (const rect of range.getClientRects()) tops.add(Math.round(rect.top))
  }
  return tops.size
}

/** Resolves after `n` animation frames. */
export function frames(n = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) =>
      left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1))
    step(n)
  })
}

/**
 * Resolves when every animation and transition on `el` has finished or
 * been cancelled (a cancelled one rejects `finished`).
 */
export async function finished(el: Element): Promise<void> {
  await Promise.all(
    el.getAnimations().map((a) => a.finished.catch(() => undefined))
  )
}

/** The CSS transitions running on `el`: property, duration and easing. */
export function transitions(el: Element) {
  return el.getAnimations().filter(isTransition).map(described)
}

const isTransition = (a: Animation): a is CSSTransition =>
  a instanceof CSSTransition
const described = (a: CSSTransition) => ({
  property: a.transitionProperty,
  duration: a.effect?.getTiming().duration,
  easing: a.effect?.getTiming().easing,
})

/**
 * What `act` starts on `on`: its CSS transitions, the opacity the first one
 * ends at, and where and how big the element was when last seen. All of it
 * read as it happens: on a busy machine a 150ms exit is over, and its element
 * gone, before the next look. A selector is for an element only `act` brings.
 *
 * Looking makes the browser work out its styles. An arrival that sets and
 * drops its first style before anything is drawn shows here, not on screen.
 */
export async function started(
  on: Element | string,
  act: () => Promise<unknown>
) {
  const seen = new Map<string, CSSTransition>()
  let last: { box: DOMRect; scale: string } | undefined
  const look = () => {
    const el = typeof on === "string" ? document.querySelector(on) : on
    if (!el?.isConnected) return
    for (const a of el.getAnimations().filter(isTransition))
      seen.set(a.transitionProperty, a)
    if (seen.size > 0)
      last = {
        box: el.getBoundingClientRect(),
        scale: getComputedStyle(el).scale,
      }
  }
  const observer = new MutationObserver(look)
  observer.observe(document, {
    attributes: true,
    childList: true,
    subtree: true,
  })
  let looking = requestAnimationFrame(function again() {
    look()
    looking = requestAnimationFrame(again)
  })
  await act()
  // Two frames, as a person would see it begin; ten if it is late. Frames,
  // not milliseconds: they stretch with a slow machine, a slow app doesn't.
  await frames()
  for (let i = 2; i < 10 && seen.size === 0; i++) await frames(1)
  look()
  cancelAnimationFrame(looking)
  observer.disconnect()
  if (!last) throw new Error("started: no transition within ten frames")
  const [first] = seen.values()
  const effect = first?.effect as KeyframeEffect | null | undefined
  return {
    transitions: [...seen.values()].map(described),
    fadesTo: effect?.getKeyframes().at(-1)?.opacity,
    ...last,
  }
}

/**
 * Where focus is, by name: a control in `trap` by its label or text;
 * anything else in full (tag, attributes, text), marked outside.
 */
function focusName(trap: Element): string {
  const el = document.activeElement
  if (!el) return "outside: nothing"
  if (trap.contains(el)) {
    const labelled = el instanceof HTMLInputElement ? el.labels?.[0] : null
    return (
      el.getAttribute("aria-label") ??
      labelled?.textContent ??
      el.textContent?.trim() ??
      el.tagName.toLowerCase()
    )
  }
  const attrs = [...el.attributes].map((a) => `${a.name}="${a.value}"`)
  return `outside: <${el.tagName.toLowerCase()} ${attrs.join(" ")}> ${el.textContent}`
}

/**
 * Presses Tab `presses` times, then Shift+Tab as often, and names where
 * focus settled after each press (audit finding A1: it must cycle through
 * the controls in `trap` and never leave). A Tab past the last control
 * lands for a frame on a Base UI modal's focus guard (a hidden span) before
 * it hands focus back in, so each press waits a frame before reading.
 */
export async function tabStops(trap: Element, presses: number) {
  const stops = { forward: [] as string[], backward: [] as string[] }
  for (const shift of [false, true]) {
    for (let i = 0; i < presses; i++) {
      await userEvent.tab({ shift })
      await frames()
      stops[shift ? "backward" : "forward"].push(focusName(trap))
    }
  }
  return stops
}

/**
 * Fonts loaded and finite animations finished: axe and screenshots
 * measure the settled state (gotchas: scan only after animations end).
 * Endless ones (a skeleton's pulse) are measured as they are.
 */
async function settled() {
  await document.fonts.ready
  const ending = document
    .getAnimations()
    .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
  await Promise.all(ending.map((a) => a.finished.catch(() => undefined)))
  await new Promise(requestAnimationFrame)
}

/** One line per axe finding: rule id and the elements it hit. */
function lines(results: axe.Result[]): string[] {
  return results.map(
    (r) => `${r.id}: ${r.nodes.map((n) => n.target.join(" ")).join(" | ")}`
  )
}

/**
 * axe on `el` in light and in dark: every violation and every incomplete
 * ("needs review") result, as e2e/a11y.spec.ts counts them.
 */
export async function axeBoth(
  el: Element
): Promise<Record<ThemeName, string[]>> {
  const found: Record<ThemeName, string[]> = { light: [], dark: [] }
  for (const theme of ["light", "dark"] as const) {
    await inTheme(theme)
    const { violations, incomplete } = await axe.run(el, {
      resultTypes: ["violations", "incomplete"],
    })
    found[theme] = [...lines(violations), ...lines(incomplete)]
  }
  return found
}

type Rgba = [number, number, number, number]

/** Any CSS colour as 8-bit sRGB, through a canvas (which resolves it). */
function rgba(css: string): Rgba {
  const ctx = new OffscreenCanvas(1, 1).getContext("2d")
  if (!ctx) throw new Error("no 2d canvas")
  ctx.fillStyle = css
  ctx.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0, a = 0] = ctx.getImageData(0, 0, 1, 1).data
  return [r, g, b, a / 255]
}

/** One 8-bit sRGB channel as linear light (WCAG 2.2). */
function linear(channel: number) {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** WCAG 2.2 relative luminance of an 8-bit sRGB colour. */
function luminance(r: number, g: number, b: number) {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

/** WCAG 2.2 contrast ratio of two luminances, in either order. */
function contrast(a: number, b: number) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

const HIDE_TEXT = `*, *::before, *::after {
  color: transparent !important;
  -webkit-text-fill-color: transparent !important;
  text-shadow: none !important;
  caret-color: transparent !important;
}`

/** A piece of text or an icon: where it is drawn and in what colour. */
type Run = { rects: DOMRect[]; color: Rgba }

/**
 * Throws when `node` or anything above it is faded with `opacity`. Opacity
 * fades text together with what it sits on, so the text's colour alone
 * can't give its contrast; measure the unfaded state instead (WCAG 1.4.3
 * exempts disabled controls, the usual reason for it).
 */
function refuseFaded(node: Element) {
  for (let at: Element | null = node; at; at = at.parentElement) {
    if (parseFloat(getComputedStyle(at).opacity) < 1)
      throw new Error(`worstContrast: opacity under 1 on <${at.localName}>`)
  }
}

/** Is `node` drawn? (Clipping, such as sr-only's 1px box, is `clip`'s job.) */
function drawn(node: Element): boolean {
  // visibility is inherited, so the node's own value is right even when it
  // is display: contents; display: none and content-visibility are asked
  // of the nearest box (a display: contents element has none).
  if (getComputedStyle(node).visibility !== "visible") return false
  let boxed: Element | null = node
  while (boxed && getComputedStyle(boxed).display === "contents")
    boxed = boxed.parentElement
  return boxed?.checkVisibility() ?? false
}

/**
 * Does `style` make its element the containing block of fixed boxes (and
 * so of absolute ones too)? A display: contents element has no box to be
 * one, and transforms and containment don't apply to inline boxes.
 */
function holdsFixed(style: CSSStyleDeclaration): boolean {
  if (style.display === "contents") return false
  const filtered = style.filter !== "none" || style.backdropFilter !== "none"
  if (style.display === "inline") return filtered
  return (
    filtered ||
    ["transform", "translate", "scale", "rotate", "perspective"].some(
      (property) => style.getPropertyValue(property) !== "none"
    ) ||
    /paint|layout|strict|content/.test(style.contain)
  )
}

/** Does `style` make its element the containing block of absolute boxes? */
function holdsAbsolute(style: CSSStyleDeclaration): boolean {
  return (
    (style.display !== "contents" && style.position !== "static") ||
    holdsFixed(style)
  )
}

/**
 * `rect` cut to what shows through every box from `node` up to `el` that
 * clips its overflow: truncated text runs on in layout under its
 * neighbours, and sr-only text spills out of its 1px box but is never
 * drawn. `contain: paint` clips the same way. Null when under a pixel is
 * left. An absolute or fixed box is clipped only from its containing block
 * up, and an inline element's overflow clips nothing.
 */
function clip(rect: DOMRect, node: Element, el: HTMLElement): DOMRect | null {
  let { left, top, right, bottom } = rect
  // Set while the walk is between an absolute or fixed box and the
  // containing block it escapes to.
  let escapesTo: ((style: CSSStyleDeclaration) => boolean) | null = null
  for (
    let at: Element | null = node;
    at && el.contains(at);
    at = at.parentElement
  ) {
    const style = getComputedStyle(at)
    if (escapesTo && !escapesTo(style)) continue
    escapesTo = null
    if (style.display !== "contents" && style.display !== "inline") {
      const box = at.getBoundingClientRect()
      const innerLeft = box.left + at.clientLeft
      const innerTop = box.top + at.clientTop
      const painted = /paint|strict|content/.test(style.contain)
      if (painted || style.overflowX !== "visible") {
        left = Math.max(left, innerLeft)
        right = Math.min(right, innerLeft + at.clientWidth)
      }
      if (painted || style.overflowY !== "visible") {
        top = Math.max(top, innerTop)
        bottom = Math.min(bottom, innerTop + at.clientHeight)
      }
    }
    if (style.position === "absolute") escapesTo = holdsAbsolute
    if (style.position === "fixed") escapesTo = holdsFixed
  }
  if (right - left <= 1 || bottom - top <= 1) return null
  return new DOMRect(left, top, right - left, bottom - top)
}

/**
 * The colour text is drawn in: -webkit-text-fill-color when set (it
 * computes to `color` otherwise). Throws on ink no single colour
 * describes: gradient text (a transparent fill over a background clipped
 * to the glyphs of this element or one above it) and outlined text.
 */
function ink(node: Element, style = getComputedStyle(node)): Rgba {
  if (parseFloat(style.webkitTextStrokeWidth) > 0)
    throw new Error(
      `worstContrast: outlined text (-webkit-text-stroke) in <${node.localName}> is not measured`
    )
  const fill = rgba(style.webkitTextFillColor || style.color)
  if (fill[3] > 0) return fill
  for (let at: Element | null = node; at; at = at.parentElement) {
    if (getComputedStyle(at).backgroundClip === "text")
      throw new Error(
        `worstContrast: gradient text (background-clip: text) in <${node.localName}> is not measured`
      )
  }
  return fill
}

const FIELDS = "input, textarea, select"
/** Inputs that draw their value (or placeholder) as text. */
const TEXT_INPUTS = new Set([
  "text",
  "search",
  "email",
  "url",
  "tel",
  "password",
  "number",
  "button",
  "submit",
  "reset",
])
/** Inputs that draw a control and no text: their labels carry the words. */
const CONTROL_INPUTS = new Set([
  "checkbox",
  "radio",
  "range",
  "color",
  "hidden",
  "image",
])

/**
 * A field's text, which isn't a text node with a box on the page: an
 * input's value or, while it is empty, its placeholder (in ::placeholder's
 * colour; Chrome hides it with the field's text fill), a textarea's text,
 * a select's chosen option. Measured over the field's content box. Null
 * for a control without text; throws on fields drawn some other way. A
 * resizable textarea with no padding has its grip in that box and fails
 * (3.26 for #111216 on white): give it padding, as shadcn's has.
 */
function fieldRun(field: Element): Run | null {
  let text = ""
  let style = getComputedStyle(field)
  if (field instanceof HTMLSelectElement) {
    if (field.multiple || field.size > 1)
      throw new Error(
        "worstContrast: a list box (select with multiple or size) is not measured"
      )
    text = field.selectedOptions[0]?.text ?? ""
  } else if (field instanceof HTMLTextAreaElement) {
    text = field.value || field.placeholder
    if (!field.value) style = getComputedStyle(field, "::placeholder")
  } else if (field instanceof HTMLInputElement) {
    if (CONTROL_INPUTS.has(field.type)) return null
    if (!TEXT_INPUTS.has(field.type))
      throw new Error(
        `worstContrast: <input type="${field.type}"> is not measured`
      )
    // Chrome draws "Submit" and "Reset" when such a button has no value.
    const label = { submit: "Submit", reset: "Reset" }[field.type]
    text = field.value || label || field.placeholder
    if (!field.value && !label) style = getComputedStyle(field, "::placeholder")
  }
  if (!text.trim()) return null
  // From the border box as painted, so its edge stays out between pixels
  // too, and computed widths: Chrome's clientLeft and
  // clientWidth on an input already leave its padding out.
  const box = getComputedStyle(field)
  const px = (value: string) => parseFloat(value) || 0
  const outer = painted(field)
  const left = outer.left + px(box.borderLeftWidth) + px(box.paddingLeft)
  const top = outer.top + px(box.borderTopWidth) + px(box.paddingTop)
  const right = outer.right - px(box.borderRightWidth) - px(box.paddingRight)
  const bottom =
    outer.bottom - px(box.borderBottomWidth) - px(box.paddingBottom)
  const content = new DOMRect(left, top, right - left, bottom - top)
  return { rects: [content], color: ink(field, style) }
}

const DRAWS_NOTHING = ["none", '""', "''"]

/**
 * Throws on content drawn by CSS: `content` in a drawn ::before or ::after
 * (text, quotes, counters, images), or a list marker. It has no node or
 * box to measure, so it would pass unmeasured: put it in the markup. An
 * empty `content` (a shape) or marker is fine.
 */
function refuseCssContent(node: Element) {
  for (const pseudo of ["::before", "::after"]) {
    const { content, display } = getComputedStyle(node, pseudo)
    if (display === "none") continue
    if (!["normal", ...DRAWS_NOTHING].includes(content))
      throw new Error(
        `worstContrast: content in ${pseudo} of <${node.localName}> is not measured`
      )
  }
  const style = getComputedStyle(node)
  if (
    style.display === "list-item" &&
    (!DRAWS_NOTHING.includes(style.listStyleType) ||
      style.listStyleImage !== "none")
  )
    throw new Error(
      `worstContrast: the list marker of <${node.localName}> is not measured`
    )
}

/**
 * Every drawn piece of text and every icon inside `el`. Text is measured
 * over its own boxes (one per line), in its own element's ink; field
 * text over the field's content box; an icon over its box, in its colour
 * (Phosphor draws in currentColor). Each box is cut to what its clipping
 * parents show.
 */
function runs(el: HTMLElement): Run[] {
  const found: Run[] = []
  const add = (node: Element, rects: DOMRect[], color: Rgba) => {
    const shown = rects
      .map((rect) => clip(rect, node, el))
      .filter((rect) => rect !== null)
    // Nothing is drawn in a transparent colour (Input OTP's real input).
    // An icon in a transparent colour is skipped too, even if it paints
    // with its own fill attribute: Phosphor icons draw in currentColor.
    if (shown.length === 0 || color[3] === 0) return
    refuseFaded(node)
    found.push({ rects: shown, color })
  }
  for (const node of [el, ...el.querySelectorAll("*")])
    if (drawn(node)) refuseCssContent(node)
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const holder = node.parentElement
    if (!holder || !node.textContent?.trim()) continue
    if (!drawn(holder)) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    add(holder, [...range.getClientRects()], ink(holder))
  }
  for (const field of el.querySelectorAll(FIELDS)) {
    const run = drawn(field) ? fieldRun(field) : null
    if (run) add(field, run.rects, run.color)
  }
  for (const icon of el.querySelectorAll("svg")) {
    if (!drawn(icon)) continue
    add(
      icon,
      [icon.getBoundingClientRect()],
      rgba(getComputedStyle(icon).color)
    )
  }
  return found
}

/**
 * The lowest contrast between any piece of text or icon in `el` and a
 * pixel drawn under it, in the current theme (tokens.md: hide all text,
 * then take the worst background pixel). Only the pixels under each piece
 * count, so borders and neighbours don't; a translucent colour is blended
 * over each pixel first, as the browser draws it.
 */
export async function worstContrast(el: HTMLElement): Promise<number> {
  await settled()
  const measured = runs(el)
  if (measured.length === 0) throw new Error("worstContrast: no text or icon")
  const { data, width, height, scale, left, top } = await pixelsWithoutText(el)
  let worst = Infinity
  for (const { rects, color } of measured) {
    const [tr, tg, tb, ta] = color
    for (const rect of rects) {
      const x0 = Math.max(0, Math.floor((rect.left - left) * scale))
      const y0 = Math.max(0, Math.floor((rect.top - top) * scale))
      const x1 = Math.min(width, Math.ceil((rect.right - left) * scale))
      const y1 = Math.min(height, Math.ceil((rect.bottom - top) * scale))
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * width + x) * 4
          const [r = 0, g = 0, b = 0] = data.subarray(i, i + 3)
          const text = luminance(
            tr * ta + r * (1 - ta),
            tg * ta + g * (1 - ta),
            tb * ta + b * (1 - ta)
          )
          worst = Math.min(worst, contrast(text, luminance(r, g, b)))
        }
      }
    }
  }
  if (worst === Infinity) throw new Error("worstContrast: nothing measured")
  return worst
}

/**
 * Waits until the wallpaper (body::before, src/styles/app.css) for the
 * current theme and screen shape is decoded, so a screenshot has it under
 * the glass instead of the plain --background.
 */
export async function wallpaperReady(): Promise<void> {
  const url = wallpaperUrl(window)
  if (!url) throw new Error("wallpaperReady: no wallpaper on the page")
  const img = new Image()
  img.src = url
  await img.decode()
}

/**
 * What to capture to see `el` as the page draws it: the outermost glass
 * around it, if any. Captured alone, a part of a glass surface blurs in the
 * white outside the capture.
 */
function captured(el: HTMLElement): HTMLElement {
  let whole = el
  for (let at = el.parentElement; at; at = at.parentElement)
    if (getComputedStyle(at).backdropFilter !== "none") whole = at
  // The rest would come back blank, and dark text on that white would pass.
  if (whole.getBoundingClientRect().height > innerHeight)
    throw new Error("taller than the screen: set a taller page.viewport")
  return whole
}

/**
 * `el` as RGBA pixels from a screenshot, `scale` device pixels per CSS px.
 * Its corner is at (`left`, `top`) in the viewport: the box rounded out to
 * whole CSS px, as Playwright captures it. The screenshot can scroll the
 * page, so the corner, and every position compared with it, is read before.
 */
async function pixels(el: HTMLElement) {
  const whole = captured(el)
  const { left: wholeLeft, top: wholeTop } = whole.getBoundingClientRect()
  const box = el.getBoundingClientRect()
  const left = Math.floor(box.left)
  const top = Math.floor(box.top)
  const scale = devicePixelRatio
  const shot = await page.screenshot({ element: whole, save: false })
  const png = await (await fetch(`data:image/png;base64,${shot}`)).blob()
  const bitmap = await createImageBitmap(png)
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) throw new Error("no 2d canvas")
  ctx.drawImage(bitmap, 0, 0)
  const x = (left - Math.floor(wholeLeft)) * scale
  const y = (top - Math.floor(wholeTop)) * scale
  const width = (Math.ceil(box.right) - left) * scale
  const height = (Math.ceil(box.bottom) - top) * scale
  if (x < 0 || y < 0 || x + width > bitmap.width || y + height > bitmap.height)
    throw new Error("drawn outside the glass it sits on: not measured")
  const { data } = ctx.getImageData(x, y, width, height)
  return { data, width, height, scale, left, top }
}

/** The same, with all text and icons hidden: only what is drawn under them. */
async function pixelsWithoutText(el: HTMLElement) {
  const hide = document.createElement("style")
  hide.textContent = HIDE_TEXT
  document.head.appendChild(hide)
  try {
    await settled()
    return await pixels(el)
  } finally {
    hide.remove()
  }
}

/**
 * How many different colours the page draws inside `el`'s box, from a
 * screenshot: 1 over a flat fill, hundreds over the wallpaper.
 */
export async function coloursIn(el: HTMLElement): Promise<number> {
  await settled()
  const { data } = await pixels(el)
  const seen = new Set<number>()
  for (let i = 0; i < data.length; i += 4)
    seen.add(
      ((data[i] ?? 0) << 16) | ((data[i + 1] ?? 0) << 8) | (data[i + 2] ?? 0)
    )
  return seen.size
}

/**
 * The highest contrast between any two pixels in `el`'s box, text drawn: 1
 * when text can't be told from what is under it. For forced colours, where
 * Chrome paints its own backplate behind text, which worstContrast hides
 * with the text. Read 2px inside the box, clear of what is around it.
 */
export async function drawnContrast(el: HTMLElement): Promise<number> {
  await settled()
  const { left, top, right, bottom } = painted(el)
  const shot = await pixels(el)
  let low = Infinity
  let high = 0
  for (let y = top + 2; y < bottom - 2; y += 1 / shot.scale) {
    for (let x = left + 2; x < right - 2; x += 1 / shot.scale) {
      const at = luminanceAt(shot, x, y)
      low = Math.min(low, at)
      high = Math.max(high, at)
    }
  }
  if (low === Infinity) throw new Error("drawnContrast: nothing measured")
  return contrast(low, high)
}

/**
 * An element's box on the whole CSS px Chrome paints it at: read half a
 * pixel off, a 1px edge is missed.
 */
function painted(el: Element) {
  const box = el.getBoundingClientRect()
  return {
    left: Math.round(box.left),
    top: Math.round(box.top),
    right: Math.round(box.right),
    bottom: Math.round(box.bottom),
  }
}

/** The luminance of the pixel drawn at (x, y) in the viewport, in CSS px. */
function luminanceAt(
  shot: Awaited<ReturnType<typeof pixels>>,
  x: number,
  y: number
) {
  const { data, width, height, scale } = shot
  const column = Math.floor((x - shot.left) * scale)
  const line = Math.floor((y - shot.top) * scale)
  if (column < 0 || column >= width || line < 0 || line >= height)
    throw new Error(`(${x}, ${y}) is outside the element`)
  const i = (line * width + column) * 4
  return luminance(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0)
}

/**
 * The contrast between two points of `el` as drawn, in CSS px from its
 * corner: a part of a control against its neighbour (WCAG 1.4.11).
 */
export async function pointContrast(
  el: HTMLElement,
  a: readonly [x: number, y: number],
  b: readonly [x: number, y: number]
): Promise<number> {
  await settled()
  const box = painted(el)
  const shot = await pixelsWithoutText(el)
  const at = ([x, y]: readonly [number, number]) =>
    luminanceAt(shot, box.left + x, box.top + y)
  return contrast(at(a), at(b))
}

/** The middle of a border this wide; 0.5px in where there is none. */
function middle(borderWidth: string) {
  return Math.max(parseFloat(borderWidth) || 0, 1) / 2
}

/** A box's largest corner radius as drawn: at most half its smaller side. */
function largestRadius(style: CSSStyleDeclaration, box: DOMRect) {
  const radii = [
    style.borderTopLeftRadius,
    style.borderTopRightRadius,
    style.borderBottomRightRadius,
    style.borderBottomLeftRadius,
  ].map((radius) => parseFloat(radius) || 0)
  return Math.min(Math.max(...radii), box.width / 2, box.height / 2)
}

/** CSS px of room `edgeContrast` needs around a control. */
const ROOM = 3

/**
 * The lowest contrast between a control's edge and the pixels just outside
 * it (WCAG 1.4.11: 3:1 for the boundary that shows where a control is),
 * as drawn: the middle of the border against 2px outside, along the
 * straight part of each side. Rounded corners are skipped (their
 * anti-aliasing blends both colours); a side with no border is read 0.5px
 * inside, its fill. `around` holds the control with 3px of room each side.
 */
export async function edgeContrast(
  control: HTMLElement,
  around: HTMLElement
): Promise<number> {
  await settled()
  const outer = around.getBoundingClientRect()
  const box = control.getBoundingClientRect()
  const room = Math.min(
    box.left - outer.left,
    outer.right - box.right,
    box.top - outer.top,
    outer.bottom - box.bottom
  )
  if (room < ROOM)
    throw new Error(`edgeContrast: needs ${ROOM}px of room around the control`)
  const style = getComputedStyle(control)
  const radius = largestRadius(style, box)
  const { left, top, right, bottom } = painted(control)
  const shot = await pixelsWithoutText(around)
  const at = (x: number, y: number) => luminanceAt(shot, x, y)
  // Where each side is read: the middle of its border, and 2px outside (the
  // far sides one device pixel less, as a pixel is named by its near corner).
  const step = 1 / shot.scale
  const inLeft = left + middle(style.borderLeftWidth)
  const inRight = right - middle(style.borderRightWidth)
  const inTop = top + middle(style.borderTopWidth)
  const inBottom = bottom - middle(style.borderBottomWidth)
  let worst = Infinity
  for (let y = top + radius; y < bottom - radius; y += step)
    worst = Math.min(
      worst,
      contrast(at(inLeft, y), at(left - 2, y)),
      contrast(at(inRight, y), at(right + 2 - step, y))
    )
  for (let x = left + radius; x < right - radius; x += step)
    worst = Math.min(
      worst,
      contrast(at(x, inTop), at(x, top - 2)),
      contrast(at(x, inBottom), at(x, bottom + 2 - step))
    )
  if (worst === Infinity) throw new Error("edgeContrast: no straight edge")
  return worst
}

/** An interaction state: how to get into it and out again (rest: neither). */
export type State = {
  name: string
  enter?: () => Promise<void> | void
  leave?: () => Promise<void> | void
}

/**
 * The checks every kit component passes in each of its states, by day and
 * at night: text and icons in `target` at `floor` or better (tokens.md,
 * Contrast: 4.5:1 for text under 18.66px bold), and no axe finding in
 * `el`. One line per failure, empty when all pass. Ends in the light theme.
 */
export async function failuresInStates(
  el: HTMLElement,
  target: HTMLElement,
  states: State[],
  floor = 4.5
): Promise<string[]> {
  const failures: string[] = []
  for (const state of states) {
    await state.enter?.()
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      const ratio = await worstContrast(target)
      if (ratio < floor)
        failures.push(`${state.name} ${theme}: ${ratio.toFixed(2)}`)
    }
    const found = await axeBoth(el)
    for (const theme of ["light", "dark"] as const)
      for (const line of found[theme])
        failures.push(`${state.name} ${theme}: ${line}`)
    await state.leave?.()
    await inTheme("light")
  }
  return failures
}

/** The same with text twice as large, as a phone's settings make it. */
export async function withLargeText<T>(look: () => T | Promise<T>): Promise<T> {
  const root = document.documentElement
  root.style.fontSize = "200%"
  try {
    await frames()
    return await look()
  } finally {
    root.style.fontSize = ""
  }
}

/** The cards that hide a part of what is in them. The page around them
 *  doesn't get wider by it, so its own width says nothing. */
export const cutOff = (el: HTMLElement): string[] =>
  [...el.querySelectorAll<HTMLElement>("[data-slot=card]")]
    .filter((card) => card.scrollWidth > card.clientWidth)
    .map((card) => card.innerText.slice(0, 40))
