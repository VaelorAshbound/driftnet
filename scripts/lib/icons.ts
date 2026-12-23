// The app icons, drawn once here (DN-10; "The drift", which the owner picked
// from four, DN-42). `pnpm icons` writes public/favicon.svg, renders the PNGs
// the manifest lists and records them in icons.lock.json
// (test/manifest.test.ts). After a change here, run it again.
import { createHash } from "node:crypto"

const SIZE = 512

type Ribbon = {
  from: number
  to: number
  y: number
  rise: number
  width: number
  tilt: number
}

/**
 * A ribbon that turns over once: a wave with two edges that cross in the
 * middle and meet at both ends. Curves, not dots: a cubic for each twelfth,
 * along the slope of the wave.
 */
function ribbon({ from, to, y, rise, width, tilt }: Ribbon): string {
  const steps = 12
  const turn = 2 * Math.PI
  const edge = (side: 1 | -1, t: number) =>
    y -
    rise * Math.sin(turn * t - 0.25) +
    tilt * (0.5 - t) -
    side * width * Math.sin(turn * t)
  const slope = (side: 1 | -1, t: number) =>
    -rise * turn * Math.cos(turn * t - 0.25) -
    tilt -
    side * width * turn * Math.cos(turn * t)
  const at = (t: number, height: number) =>
    `${(from + (to - from) * t).toFixed(1)} ${height.toFixed(1)}`
  const along = (side: 1 | -1, start: number, step: number) =>
    Array.from({ length: steps }, (_, i) => {
      const a = start + i * step
      const b = a + step
      return `C${at(a + step / 3, edge(side, a) + (slope(side, a) * step) / 3)} ${at(b - step / 3, edge(side, b) - (slope(side, b) * step) / 3)} ${at(b, edge(side, b))}`
    }).join("")
  return `M${at(0, edge(1, 0))}${along(1, 0, 1 / steps)}${along(-1, 1, -1 / steps)}Z`
}

/** The ribbon of light, the shine along it, and its echo: thin glass, whose
 *  rim shows where its line lies over its fill. */
const LIGHT = { from: 74, to: 438, y: 222, rise: 92, width: 46, tilt: 40 }
const light = ribbon(LIGHT)
const shine = ribbon({ ...LIGHT, y: 198, rise: 94, width: 9 })
const echo = ribbon({
  from: 118,
  to: 410,
  y: 338,
  rise: 66,
  width: 15,
  tilt: 34,
})

type Stops = readonly (readonly [
  offset: number,
  color: string,
  opacity?: number,
])[]

/** Exported for the contrast test (test/manifest.test.ts). */
export const COLORS = {
  ground: [
    [0, "#33205f"],
    [0.55, "#150e2b"],
    [1, "#07070b"],
  ],
  light: [
    [0, "#ffe3f3"],
    [0.27, "#f5a9dc"],
    [0.48, "#a47cf5"],
    [0.54, "#8a6bf5"],
    [0.76, "#a7b6ff"],
    [1, "#e8f3ff"],
  ],
  echo: [
    [0, "#f3a5da", 0.75],
    [0.5, "#9d86f7", 0.8],
    [1, "#a9ccff", 0.75],
  ],
} as const satisfies Record<string, Stops>

const stops = (colors: Stops) =>
  colors
    .map(
      ([at, color, opacity = 1]) =>
        `<stop offset="${at}" stop-color="${color}"${opacity < 1 ? ` stop-opacity="${opacity}"` : ""}/>`
    )
    .join("")
const DEFS = `<defs><radialGradient id="ground" gradientUnits="userSpaceOnUse" cx="256" cy="240" r="370">${stops(COLORS.ground)}</radialGradient><linearGradient id="light" gradientUnits="userSpaceOnUse" x1="74" y1="180" x2="438" y2="280">${stops(COLORS.light)}</linearGradient><linearGradient id="echo" gradientUnits="userSpaceOnUse" x1="118" y1="0" x2="410" y2="0">${stops(COLORS.echo)}</linearGradient><filter id="glow" x="-30%" y="-50%" width="160%" height="200%"><feGaussianBlur stdDeviation="28"/></filter><filter id="soft" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="6"/></filter></defs>`

const ground = (corner: number) =>
  `<rect width="${SIZE}" height="${SIZE}" rx="${corner}" fill="url(#ground)"/>`

const stroked = (path: string, paint: string, width: number, more = "") =>
  `<path d="${path}" fill="${paint}" stroke="${paint}" stroke-width="${width}" stroke-linejoin="round"${more}/>`

const drift = `<path d="${light}" fill="url(#light)" filter="url(#glow)" opacity=".75"/>${stroked(echo, "url(#echo)", 8)}${stroked(light, "url(#light)", 12)}<path d="${shine}" fill="#fff" filter="url(#soft)" opacity=".7"/>`

const scaled = (scale: number, body: string) =>
  `<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${body}</g>`

export type IconPurpose = "any" | "maskable" | "monochrome"

/** The SVG for each purpose, 512 x 512 units. */
export function iconSvg(purpose: IconPurpose): string {
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">`
  switch (purpose) {
    // Rounded tile, as the favicon and wherever no mask is applied.
    case "any":
      return `${open}${DEFS}${ground(128)}${drift}</svg>`
    // Full bleed: the launcher cuts its own shape. The mark is inside the
    // safe zone (a circle of 80% of the width) at its own size; its glow
    // may be cut.
    case "maskable":
      return `${open}${DEFS}${ground(0)}${drift}</svg>`
    // Android's themed icons use only the alpha channel, so: the mark
    // alone, on nothing, its echo fainter. (A notification badge too, but
    // only when the page passes it as `badge`: DN-9.)
    case "monochrome":
      return `${open}${scaled(0.74, stroked(light, "#ffffff", 16) + stroked(echo, "#ffffff", 12, ` opacity=".7"`))}</svg>`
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
