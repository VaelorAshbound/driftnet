import axe from "axe-core"
import type { ReactNode } from "react"
import { flushSync } from "react-dom"
import { createRoot, type Root } from "react-dom/client"
import { page } from "vite-plus/test/browser"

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
  main.innerHTML = html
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

/**
 * Every visible piece of text and every icon inside `el`. Text is measured
 * over its own boxes (one per line), in its own element's colour; an icon
 * over its box, in its colour (Phosphor draws in currentColor). Text inside
 * an element clipped to a pixel or less is for screen readers (sr-only):
 * its words spill out of the clip in layout but are never drawn. A
 * `display: contents` element has no box at all, so it is passed over.
 */
function runs(el: HTMLElement): Run[] {
  const shown = (node: Element): boolean => {
    for (
      let at: Element | null = node;
      at && el.contains(at);
      at = at.parentElement
    ) {
      if (getComputedStyle(at).display === "contents") continue
      const { width, height } = at.getBoundingClientRect()
      if (width <= 1 || height <= 1) return false
    }
    return true
  }
  const found: Run[] = []
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const holder = node.parentElement
    if (!holder || !node.textContent?.trim() || !shown(holder)) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    const rects = [...range.getClientRects()].filter(
      (r) => r.width > 1 && r.height > 1
    )
    if (rects.length === 0) continue
    refuseFaded(holder)
    found.push({ rects, color: rgba(getComputedStyle(holder).color) })
  }
  for (const icon of el.querySelectorAll("svg")) {
    const box = icon.getBoundingClientRect()
    if (box.width <= 1 || box.height <= 1) continue
    refuseFaded(icon)
    found.push({ rects: [box], color: rgba(getComputedStyle(icon).color) })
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
  const box = el.getBoundingClientRect()
  const hide = document.createElement("style")
  hide.textContent = HIDE_TEXT
  document.head.appendChild(hide)
  let shot: string
  try {
    await settled()
    shot = await page.screenshot({ element: el, save: false })
  } finally {
    hide.remove()
  }
  const png = await (await fetch(`data:image/png;base64,${shot}`)).blob()
  const bitmap = await createImageBitmap(png)
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("no 2d canvas")
  ctx.drawImage(bitmap, 0, 0)
  const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
  const scale = bitmap.width / box.width
  let worst = Infinity
  for (const { rects, color } of measured) {
    const [tr, tg, tb, ta] = color
    for (const rect of rects) {
      const x0 = Math.max(0, Math.floor((rect.left - box.left) * scale))
      const y0 = Math.max(0, Math.floor((rect.top - box.top) * scale))
      const x1 = Math.min(
        bitmap.width,
        Math.ceil((rect.right - box.left) * scale)
      )
      const y1 = Math.min(
        bitmap.height,
        Math.ceil((rect.bottom - box.top) * scale)
      )
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * bitmap.width + x) * 4
          const [r = 0, g = 0, b = 0] = data.subarray(i, i + 3)
          const text = luminance(
            tr * ta + r * (1 - ta),
            tg * ta + g * (1 - ta),
            tb * ta + b * (1 - ta)
          )
          const back = luminance(r, g, b)
          const ratio =
            (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05)
          worst = Math.min(worst, ratio)
        }
      }
    }
  }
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
