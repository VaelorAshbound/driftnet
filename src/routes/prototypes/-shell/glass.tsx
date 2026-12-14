// DN-11 prototype: the lens behind the glass. Chromium draws an SVG filter
// as a backdrop-filter, so an feDisplacementMap can bend what is under the
// bar: flat in the middle, squeezed toward the centre at the rounded rim, as
// a thick piece of glass does. Elsewhere the same surfaces fall back to a
// plain blur (chrome.css).
//
// The maps are same-origin PNG files, not data URLs: the page's CSP is
// `img-src 'self'`, and feImage fetches like an image. Each map fits one
// fixed-size surface (red = x shift, green = y shift, 128 = none), drawn from
// the signed distance to the rounded rectangle on a quarter-circle profile.
//
// They are named by path, not imported: Vite copies every imported asset
// into the build even when the module that imports it is dropped, and the
// service worker would then precache them. The dev server serves the source
// tree as it is, and the prototype only runs there.
import { useSyncExternalStore } from "react"

export type LensShape = "pill" | "block"

const DIR = "/src/routes/prototypes/-shell/lens"
const MAPS: Record<LensShape, { bar: string; rail: string; orb: string }> = {
  pill: {
    bar: `${DIR}/bar-pill.png`,
    rail: `${DIR}/rail-pill.png`,
    orb: `${DIR}/orb-round.png`,
  },
  block: {
    bar: `${DIR}/bar-block.png`,
    rail: `${DIR}/rail-block.png`,
    orb: `${DIR}/orb-block.png`,
  },
}

/** The tab bar is this size in every variant; the maps are drawn for it. */
export const BAR = { long: 328, short: 64 }
export const ORB = 48

function Lens({
  id,
  href,
  width,
  height,
  bend,
  fringe,
}: {
  id: string
  href: string
  width: number
  height: number
  /** The largest shift in px is half of this. */
  bend: number
  /** How far red and blue part at the rim, 0 for none. */
  fringe: number
}) {
  const map = (
    <feImage
      href={href}
      x="0"
      y="0"
      width={width}
      height={height}
      preserveAspectRatio="none"
      result="map"
    />
  )
  if (fringe === 0)
    return (
      <filter
        id={id}
        x="0"
        y="0"
        width="100%"
        height="100%"
        colorInterpolationFilters="sRGB"
      >
        {map}
        <feDisplacementMap
          in="SourceGraphic"
          in2="map"
          scale={bend}
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    )
  // Three bends, one per colour, added back together: red bends least and
  // blue most, which leaves a thin prism fringe on the rim.
  return (
    <filter
      id={id}
      x="0"
      y="0"
      width="100%"
      height="100%"
      colorInterpolationFilters="sRGB"
    >
      {map}
      <feDisplacementMap
        in="SourceGraphic"
        in2="map"
        scale={bend * (1 - fringe)}
        xChannelSelector="R"
        yChannelSelector="G"
        result="bendR"
      />
      <feColorMatrix
        in="bendR"
        type="matrix"
        values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
        result="red"
      />
      <feDisplacementMap
        in="SourceGraphic"
        in2="map"
        scale={bend}
        xChannelSelector="R"
        yChannelSelector="G"
        result="bendG"
      />
      <feColorMatrix
        in="bendG"
        type="matrix"
        values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
        result="green"
      />
      <feDisplacementMap
        in="SourceGraphic"
        in2="map"
        scale={bend * (1 + fringe)}
        xChannelSelector="R"
        yChannelSelector="G"
        result="bendB"
      />
      <feColorMatrix
        in="bendB"
        type="matrix"
        values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
        result="blue"
      />
      <feComposite
        in="red"
        in2="green"
        operator="arithmetic"
        k1="0"
        k2="1"
        k3="1"
        k4="0"
        result="rg"
      />
      <feComposite
        in="rg"
        in2="blue"
        operator="arithmetic"
        k1="0"
        k2="1"
        k3="1"
        k4="0"
      />
    </filter>
  )
}

/** The three lens filters chrome.css points at. */
export function LensDefs({
  shape,
  bend,
  fringe,
}: {
  shape: LensShape
  bend: number
  fringe: number
}) {
  const maps = MAPS[shape]
  return (
    <svg className="lens-defs" width="0" height="0" aria-hidden="true">
      <defs>
        <Lens
          id="dn-lens-bar"
          href={maps.bar}
          width={BAR.long}
          height={BAR.short}
          bend={bend}
          fringe={fringe}
        />
        <Lens
          id="dn-lens-rail"
          href={maps.rail}
          width={BAR.short}
          height={BAR.long}
          bend={bend}
          fringe={fringe}
        />
        <Lens
          id="dn-lens-orb"
          href={maps.orb}
          width={ORB}
          height={ORB}
          bend={bend * 0.7}
          fringe={fringe}
        />
      </defs>
    </svg>
  )
}

function subscribe() {
  return () => {}
}
// `@supports` can't answer this: every browser parses url() here, and only
// Chromium draws it. Its user-agent hints are the honest signal.
function drawsLens() {
  const hints: unknown = Reflect.get(navigator, "userAgentData")
  if (typeof hints === "object" && hints !== null) {
    const brands: unknown = Reflect.get(hints, "brands")
    if (Array.isArray(brands))
      return brands.some(
        (entry: unknown) =>
          typeof entry === "object" &&
          entry !== null &&
          Reflect.get(entry, "brand") === "Chromium"
      )
  }
  return false
}

/** True in browsers that draw an SVG filter as a backdrop. */
export function useLens(): boolean {
  return useSyncExternalStore(subscribe, drawsLens, () => false)
}
