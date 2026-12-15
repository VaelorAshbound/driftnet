// DN-10: the app icons, drawn once here. `pnpm icons` writes
// public/favicon.svg, renders the PNGs the manifest lists and records them
// in icons.lock.json (test/manifest.test.ts). Placeholder mark until the
// design (DN-11, DN-12) replaces it: change ACCENT and `mark`, then run
// `pnpm icons` again.
import { createHash } from "node:crypto"

// The tile's own colour (DN-10's dark theme colour). DN-13 moved the theme
// colour to the design's background; the icons keep theirs until the mark
// is redesigned.
const INK = "#0b1020"
const ACCENT = "#5eead4"

// A wave under a dot, on a 32-unit grid centered on (16, 16). With the
// stroke, it spans x 4.5-27.5 and y 7.5-24.5.
const mark = (color: string) =>
  `<path d="M6 19c3.3-5.3 6.7-5.3 10 0s6.7 5.3 10 0" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="10" r="2.5" fill="${color}"/>`

const scaled = (scale: number, body: string) =>
  `<g transform="translate(16 16) scale(${scale}) translate(-16 -16)">${body}</g>`

export type IconPurpose = "any" | "maskable" | "monochrome"

/** The SVG for each purpose, 32 x 32 units. */
export function iconSvg(purpose: IconPurpose): string {
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">`
  switch (purpose) {
    // Rounded tile, as the favicon and wherever no mask is applied.
    case "any":
      return `${open}<rect width="32" height="32" rx="8" fill="${INK}"/>${mark(ACCENT)}</svg>`
    // Full bleed: the launcher cuts its own shape, so the mark shrinks
    // into the safe zone (a circle of 80% of the width).
    case "maskable":
      return `${open}<rect width="32" height="32" fill="${INK}"/>${scaled(0.8, mark(ACCENT))}</svg>`
    // Android's themed icons use only the alpha channel, so: the mark
    // alone, opaque, on nothing. (A notification badge too, but only when
    // the page passes it as `badge`: DN-9.)
    case "monochrome":
      return `${open}${scaled(0.7, mark("#ffffff"))}</svg>`
  }
}

export type Icon = { file: string; size: number; purpose: IconPurpose }

export const ICONS: readonly Icon[] = [
  { file: "icon-192.png", size: 192, purpose: "any" },
  { file: "icon-512.png", size: 512, purpose: "any" },
  { file: "maskable-192.png", size: 192, purpose: "maskable" },
  { file: "maskable-512.png", size: 512, purpose: "maskable" },
  { file: "monochrome-512.png", size: 512, purpose: "monochrome" },
]

export const sha256 = (data: string | Uint8Array) =>
  createHash("sha256").update(data).digest("hex")

/** The page `pnpm icons` screenshots: the SVG at its pixel size. */
export const iconPage = ({ size, purpose }: Icon) =>
  `<!doctype html><body style="margin:0">${iconSvg(purpose).replace(
    "<svg ",
    `<svg width="${size}" height="${size}" style="display:block" `
  )}</body>`

/** What a PNG is rendered from: changes whenever the drawing does. */
export const drawingHash = (icon: Icon) => sha256(iconPage(icon))
