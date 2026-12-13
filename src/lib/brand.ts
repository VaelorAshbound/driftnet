// The browser and OS chrome around the app (DN-10): status bar, task
// switcher, splash. Placeholder until the design (DN-11, DN-12). The icons
// draw on the dark one; public/manifest.webmanifest repeats it
// (test/manifest.test.ts checks).
export const THEME_COLOR = {
  light: "#ffffff",
  dark: "#0b1020",
} as const
