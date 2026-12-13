import { describe, expect, test } from "vite-plus/test"
import {
  type MetricsEnv,
  orientationOf,
  readMetrics,
  refreshRate,
  report,
} from "./device-metrics.ts"

// DN-7: what the /dev/device page measures on the owner's phone. The page
// passes in the real window; these tests pass a fake one.
function env(over: Partial<MetricsEnv> = {}, media: string[] = []) {
  const probed: [string, string][] = []
  const base: MetricsEnv = {
    screen: {
      width: 412,
      height: 915,
      availWidth: 412,
      availHeight: 915,
      orientation: { type: "portrait-primary", angle: 0 },
    },
    innerWidth: 412,
    innerHeight: 803.333,
    devicePixelRatio: 3.5,
    visualViewport: { width: 412, height: 803.333, scale: 1 },
    clientWidth: 412,
    clientHeight: 803,
    maxTouchPoints: 10,
    matches: (query) => media.includes(query),
    probe: (property, value) => {
      probed.push([property, value])
      const px: Record<string, number> = {
        "env(safe-area-inset-top)": 48.571,
        "env(safe-area-inset-bottom)": 16,
        "100svh": 755,
        "100lvh": 915,
        "100dvh": 803.333,
      }
      return px[value] ?? 0
    },
    ...over,
  }
  return { env: base, probed }
}

describe("readMetrics", () => {
  test("reads sizes, ratio, insets and viewport units, rounded to 0.01", () => {
    const { env: e, probed } = env()
    const r = readMetrics(e)
    expect(r.screen).toEqual({
      width: 412,
      height: 915,
      availWidth: 412,
      availHeight: 915,
    })
    expect(r.orientation).toEqual({ type: "portrait-primary", angle: 0 })
    expect(r.viewport).toEqual({
      innerWidth: 412,
      innerHeight: 803.33,
      clientWidth: 412,
      clientHeight: 803,
      visualWidth: 412,
      visualHeight: 803.33,
      scale: 1,
    })
    expect(r.dpr).toBe(3.5)
    expect(r.safeArea).toEqual({ top: 48.57, right: 0, bottom: 16, left: 0 })
    expect(r.units).toEqual({ svh: 755, lvh: 915, dvh: 803.33 })
    expect(r.maxTouchPoints).toBe(10)
    // Insets need padding (an env() in a length), units need height.
    expect(probed).toContainEqual(["padding-top", "env(safe-area-inset-top)"])
    expect(probed).toContainEqual(["height", "100dvh"])
  })

  test("without visualViewport or screen.orientation it still reads", () => {
    const { env: e } = env({
      visualViewport: null,
      screen: { width: 915, height: 412, availWidth: 915, availHeight: 412 },
    })
    const r = readMetrics(e)
    expect(r.viewport.visualWidth).toBeNull()
    expect(r.viewport.visualHeight).toBeNull()
    expect(r.viewport.scale).toBeNull()
    expect(r.orientation).toEqual({ type: "landscape", angle: null })
  })

  test.each([
    [[], "browser"],
    [["(display-mode: standalone)"], "standalone"],
    [["(display-mode: minimal-ui)"], "minimal-ui"],
    [
      ["(display-mode: fullscreen)", "(display-mode: standalone)"],
      "fullscreen",
    ],
    [["(display-mode: window-controls-overlay)"], "window-controls-overlay"],
  ])("display mode %j is %s", (media, mode) => {
    expect(readMetrics(env({}, media).env).displayMode).toBe(mode)
  })

  test("reads the media features a phone layout depends on", () => {
    const r = readMetrics(
      env({}, [
        "(pointer: coarse)",
        "(hover: none)",
        "(prefers-color-scheme: dark)",
        "(prefers-reduced-motion: reduce)",
        "(color-gamut: p3)",
        "(dynamic-range: high)",
      ]).env
    )
    expect(r.media).toEqual({
      pointer: "coarse",
      hover: false,
      colorScheme: "dark",
      reducedMotion: true,
      colorGamut: "p3",
      dynamicRange: "high",
    })
  })

  test("a desktop reads as fine pointer, hover, light, sRGB, standard", () => {
    const r = readMetrics(
      env({}, ["(pointer: fine)", "(hover: hover)", "(color-gamut: srgb)"]).env
    )
    expect(r.media).toEqual({
      pointer: "fine",
      hover: true,
      colorScheme: "light",
      reducedMotion: false,
      colorGamut: "srgb",
      dynamicRange: "standard",
    })
  })

  test.each([
    [[], "none", "unknown"],
    [["(color-gamut: rec2020)", "(color-gamut: p3)"], "none", "rec2020"],
  ])("pointer and gamut fall back (%j)", (media, pointer, gamut) => {
    const r = readMetrics(env({}, media).env)
    expect(r.media.pointer).toBe(pointer)
    expect(r.media.colorGamut).toBe(gamut)
  })
})

describe("orientationOf", () => {
  test.each([
    ["portrait-primary", 412, 915, "portrait"],
    ["landscape-secondary", 412, 915, "landscape"],
    ["landscape", 915, 412, "landscape"],
    ["portrait", 412, 915, "portrait"],
  ])("%s at %dx%d is %s", (type, width, height, want) => {
    const { env: e } = env({
      screen: {
        width,
        height,
        availWidth: width,
        availHeight: height,
        orientation: { type, angle: 0 },
      },
    })
    expect(orientationOf(readMetrics(e))).toBe(want)
  })
})

describe("refreshRate", () => {
  test("median and peak from frame timestamps", () => {
    // 8.33 ms frames (120 Hz) with one slow 16.67 ms frame.
    const times = [0, 8.33, 16.67, 25, 33.33, 50, 58.33, 66.67, 75, 83.33]
    expect(refreshRate(times)).toEqual({
      medianHz: 120,
      peakHz: 120,
      frames: 10,
    })
  })

  test("a 60 Hz screen", () => {
    const times = Array.from({ length: 30 }, (_, i) => i * 16.667)
    expect(refreshRate(times)).toEqual({ medianHz: 60, peakHz: 60, frames: 30 })
  })

  test("needs two frames, and ignores repeated timestamps", () => {
    expect(refreshRate([])).toBeNull()
    expect(refreshRate([5])).toBeNull()
    expect(refreshRate([5, 5, 5])).toBeNull()
  })
})

describe("report", () => {
  test("pretty JSON with both orientations, refresh rate and the browser", () => {
    const portrait = readMetrics(env().env)
    const text = report({
      readings: { portrait },
      refresh: { medianHz: 120, peakHz: 120, frames: 90 },
      userAgent: "Mozilla/5.0 (Linux; Android 10; K)",
      uaData: { model: "25113PN0EG", platformVersion: "16.0.0" },
    })
    const parsed = JSON.parse(text) as Record<string, unknown>
    expect(Object.keys(parsed)).toEqual([
      "userAgent",
      "uaData",
      "refresh",
      "portrait",
      "landscape",
    ])
    expect(parsed.landscape).toBeNull()
    expect(parsed.portrait).toEqual(portrait)
    expect(text).toContain('\n  "refresh": {')
  })
})
