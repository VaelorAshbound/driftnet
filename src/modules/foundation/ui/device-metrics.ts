// DN-7: what the dev-only /dev/device page measures on the owner's phone,
// so the design (DN-11) and the Playwright profile `xiaomi-17-ultra` start
// from the real screen instead of a guess. Pure: the page passes in the
// window (MetricsEnv); the tests pass a fake one.

/** Sets one CSS property on a fixed, hidden element and returns its px. */
export type Probe = (property: string, value: string) => number

export type MetricsEnv = {
  screen: {
    width: number
    height: number
    availWidth: number
    availHeight: number
    orientation?: { type: string; angle: number }
  }
  innerWidth: number
  innerHeight: number
  devicePixelRatio: number
  visualViewport: { width: number; height: number; scale: number } | null
  /** document.documentElement.clientWidth/Height */
  clientWidth: number
  clientHeight: number
  maxTouchPoints: number
  matches: (mediaQuery: string) => boolean
  probe: Probe
}

export type Reading = ReturnType<typeof readMetrics>
export type Orientation = "portrait" | "landscape"
export type Refresh = { medianHz: number; peakHz: number; frames: number }

const round = (px: number) => Math.round(px * 100) / 100

const DISPLAY_MODES = [
  "fullscreen",
  "standalone",
  "minimal-ui",
  "window-controls-overlay",
] as const

function firstMatch(
  matches: (q: string) => boolean,
  feature: string,
  values: readonly string[],
  fallback: string
): string {
  return values.find((v) => matches(`(${feature}: ${v})`)) ?? fallback
}

export function readMetrics(env: MetricsEnv) {
  const { screen, visualViewport: vv, matches, probe } = env
  const inset = (side: string) =>
    round(probe(`padding-${side}`, `env(safe-area-inset-${side})`))
  const unit = (u: string) => round(probe("height", `100${u}`))
  return {
    screen: {
      width: screen.width,
      height: screen.height,
      availWidth: screen.availWidth,
      availHeight: screen.availHeight,
    },
    // Without the Screen Orientation API, the shape tells which way it is.
    orientation: screen.orientation
      ? { type: screen.orientation.type, angle: screen.orientation.angle }
      : {
          type: screen.width > screen.height ? "landscape" : "portrait",
          angle: null,
        },
    viewport: {
      innerWidth: round(env.innerWidth),
      innerHeight: round(env.innerHeight),
      clientWidth: env.clientWidth,
      clientHeight: env.clientHeight,
      visualWidth: vv ? round(vv.width) : null,
      visualHeight: vv ? round(vv.height) : null,
      scale: vv ? vv.scale : null,
    },
    dpr: env.devicePixelRatio,
    // The gesture bar and the camera cutout, as the page sees them.
    safeArea: {
      top: inset("top"),
      right: inset("right"),
      bottom: inset("bottom"),
      left: inset("left"),
    },
    // Smallest, largest and current viewport height (browser bars in or out).
    units: { svh: unit("svh"), lvh: unit("lvh"), dvh: unit("dvh") },
    displayMode: firstMatch(matches, "display-mode", DISPLAY_MODES, "browser"),
    maxTouchPoints: env.maxTouchPoints,
    media: {
      pointer: firstMatch(matches, "pointer", ["coarse", "fine"], "none"),
      hover: matches("(hover: hover)"),
      colorScheme: matches("(prefers-color-scheme: dark)") ? "dark" : "light",
      reducedMotion: matches("(prefers-reduced-motion: reduce)"),
      colorGamut: firstMatch(
        matches,
        "color-gamut",
        ["rec2020", "p3", "srgb"],
        "unknown"
      ),
      dynamicRange: matches("(dynamic-range: high)") ? "high" : "standard",
    },
  }
}

export function orientationOf(reading: Reading): Orientation {
  return reading.orientation.type.startsWith("landscape")
    ? "landscape"
    : "portrait"
}

/**
 * The screen's refresh rate from requestAnimationFrame timestamps: the
 * median frame, and the peak (10th-percentile frame) an LTPO screen reaches
 * while something moves. Null until two distinct frames exist.
 */
export function refreshRate(timestamps: readonly number[]): Refresh | null {
  const intervals: number[] = []
  let last: number | undefined
  for (const t of timestamps) {
    if (last !== undefined && t > last) intervals.push(t - last)
    last = t
  }
  intervals.sort((a, b) => a - b)
  const median = intervals[Math.floor(intervals.length / 2)]
  const peak = intervals[Math.floor(intervals.length / 10)]
  if (median === undefined || peak === undefined) return null
  return {
    medianHz: Math.round(1000 / median),
    peakHz: Math.round(1000 / peak),
    frames: timestamps.length,
  }
}

/** What the owner copies from the page and sends back: pretty JSON. */
export function report(input: {
  readings: Partial<Record<Orientation, Reading>>
  refresh: Refresh | null
  userAgent: string
  uaData: Record<string, unknown> | null
}): string {
  return JSON.stringify(
    {
      userAgent: input.userAgent,
      uaData: input.uaData,
      refresh: input.refresh,
      portrait: input.readings.portrait ?? null,
      landscape: input.readings.landscape ?? null,
    },
    null,
    2
  )
}
