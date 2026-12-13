import type { PlaywrightTestOptions } from "@playwright/test"

// DN-7: the owner's phone, measured on /dev/device (2026-12-13, Brave 158 on
// Android 17, portrait, browser bars shown). docs/device-xiaomi-17-ultra.md
// has the full reading and what it means for the design.
export const xiaomi17Ultra = {
  userAgent:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36",
  // The small viewport (100svh): what is visible with the toolbars shown.
  viewport: { width: 400, height: 697 },
  screen: { width: 400, height: 870 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  colorScheme: "dark",
} satisfies Partial<PlaywrightTestOptions>
