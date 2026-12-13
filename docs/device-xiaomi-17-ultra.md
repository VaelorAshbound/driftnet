# Device: Xiaomi 17 Ultra (the owner's phone)

Measured by the owner on the page `/dev/device` (DN-7) on 2026-12-13:
Brave 158 (Chromium 158) on Android 17, dark mode, power-saving mode on, in the
browser (not installed). Since DN-32 the page also runs in production, so the
installed app (Chrome WebAPK, standalone) can be measured the same way; it
shows the readings and sends nothing.
The Playwright project `xiaomi-17-ultra` (`e2e/devices.ts`) uses these numbers, and
every e2e test, axe included, runs on it.

## What the design starts from

| | Portrait | Landscape |
|---|---|---|
| Screen (CSS px) | 400 × 870 | 870 × 400 |
| Visible with toolbars shown (`100svh`) | 400 × 697 | 821 × 276 |
| Visible with toolbars hidden (`100lvh`) | 400 × 801 | 821 × 332 |
| Device pixel ratio | 3 (1200 × 2610 device px) | 3 |
| Safe-area insets in the browser | 0 on every side | 0 |

- **Design width: 400 px.** Phone layouts are checked at 400 wide, and nothing may
  scroll sideways there.
- **The first screen is 697 px tall**, with the toolbars shown. Primary actions
  (approve, send) must fit there, without depending on the toolbars hiding.
  The toolbars take 104 px, which come back when they hide (`100dvh` follows them).
- **Landscape is short: 276 px with toolbars.** Sheets and dialogs must scroll in
  landscape, and nothing may be pinned that would cover half the screen.
- **Landscape loses 49 px of width** to the camera side, and the browser keeps that
  strip out of the page (safe-area insets stay 0). Insets only matter once the app is
  installed and draws edge to edge: measured again in DN-10.
- **DPR 3:** 1/3 px hairlines are real on this screen, and raster images need 3×
  sources (or SVG).
- **Touch, no hover:** `pointer: coarse`, `hover: none`, 5 touch points. Nothing may
  depend on hover, and targets are at least 44 × 44 px.
- **Dark mode is what the owner uses:** dark is the primary theme, and light must
  still pass axe.

## Findings to plan around

- **60 Hz, measured in power-saving mode.** `requestAnimationFrame` ran at 60 Hz
  (median and peak, 240 frames, scrolling) with power saving on, which caps the
  refresh rate. The owner normally uses peak performance, where the panel can reach
  120 Hz. Motion must still look right at 60 Hz (power saving, a hot phone); 120 Hz
  is a bonus. Measure again installed and with power saving off (DN-10).
- **The browser reports `color-gamut: srgb`, but `dynamic-range: high`.** Wide-gamut
  (P3) colors get mapped down to sRGB here, so the palette is defined in sRGB, with P3
  only as an enhancement behind `@media (color-gamut: p3)` (DN-11).
- **Brave, not Chrome.** Brave hides the phone model (`uaData.model` is empty) and
  sends Chrome's reduced user agent. That doesn't matter for layout, but it matters
  for two later tasks:
  - **Web push (DN-9):** on Android, Brave delivers push only when "Use Google
    services for push messaging" is turned on in its settings. Check this first.
  - **Install (DN-10):** test "Install app" in Brave. Brave's Shields must not block
    the service worker or the manifest.

## Reading (condensed)

The page's report, shortened by hand: both orientations' shared values are under
`both`, and sizes are written as "width × height".

```json
{
  "browser": "Brave 158 (Chromium 158.0.0.0), Android 17.0.0, mobile",
  "userAgent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36",
  "refresh": { "medianHz": 60, "peakHz": 60, "frames": 240 },
  "portrait": {
    "screen": { "width": 400, "height": 870 },
    "orientation": "portrait-primary, 0°",
    "viewport": { "inner": "400 × 697", "client": "400 × 697", "visual": "400 × 697.33" },
    "units": { "svh": 697.33, "lvh": 801.33, "dvh": 697.33 }
  },
  "landscape": {
    "screen": { "width": 870, "height": 400 },
    "orientation": "landscape-primary, 90°",
    "viewport": { "inner": "821 × 332", "client": "821 × 276", "visual": "821.33 × 332" },
    "units": { "svh": 276, "lvh": 332, "dvh": 332 }
  },
  "both": {
    "dpr": 3,
    "safeArea": { "top": 0, "right": 0, "bottom": 0, "left": 0 },
    "displayMode": "browser",
    "maxTouchPoints": 5,
    "media": {
      "pointer": "coarse", "hover": false, "colorScheme": "dark",
      "reducedMotion": false, "colorGamut": "srgb", "dynamicRange": "high"
    }
  }
}
```

The page itself is checked by hand (dev server, emulated phone, then the real one):
it never ships, and its measuring logic is unit-tested.

Still to measure, installed (DN-10): display mode `standalone`, the gesture-bar
inset at the bottom, and the refresh rate outside the browser.
