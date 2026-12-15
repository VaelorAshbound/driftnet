// The browser and OS chrome around the app (DN-10): status bar, task
// switcher, splash. The page's own background, --background in
// docs/design/tokens.md (DN-13), so the chrome and the page match.
// public/manifest.webmanifest repeats the dark one (test/manifest.test.ts
// checks).
export const THEME_COLOR = {
  light: "#ebe3f3",
  dark: "#07070b",
} as const
