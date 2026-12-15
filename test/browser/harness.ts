import axe from "axe-core"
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

/**
 * Adds markup to a fresh <main> (axe expects content in a landmark) and
 * returns its first element. The previous one is removed.
 */
export function mount(html: string): HTMLElement {
  document.querySelector("main[data-harness]")?.remove()
  const main = document.createElement("main")
  main.dataset.harness = ""
  main.innerHTML = html
  document.body.appendChild(main)
  const first = main.firstElementChild
  if (!(first instanceof HTMLElement)) throw new Error(`mount: ${html}`)
  return first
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

/**
 * The lowest contrast between `el`'s text colour and any pixel drawn
 * under it, in the current theme (tokens.md: hide all text, then take the
 * worst background pixel). A translucent text colour is blended over each
 * pixel first, as the browser draws it.
 */
export async function worstContrast(el: HTMLElement): Promise<number> {
  await settled()
  const [tr, tg, tb, ta] = rgba(getComputedStyle(el).color)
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
  let worst = Infinity
  for (let i = 0; i < data.length; i += 4) {
    const [r = 0, g = 0, b = 0] = data.subarray(i, i + 3)
    const text = luminance(
      tr * ta + r * (1 - ta),
      tg * ta + g * (1 - ta),
      tb * ta + b * (1 - ta)
    )
    const back = luminance(r, g, b)
    const ratio = (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05)
    worst = Math.min(worst, ratio)
  }
  return worst
}
