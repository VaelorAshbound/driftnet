import { defineConfig } from "@playwright/test"
import base from "./playwright.config"

// `pnpm a11y:live` (CONSTRAINTS.md, axe row): the axe spec against
// production after a deploy, with no local server. Its own file, so the
// normal config can never point elsewhere: a stray variable could have run
// every e2e spec against production, including the one that posts error
// reports on purpose (DN-6 review).
export default defineConfig({
  ...base,
  testMatch: "a11y.spec.ts",
  use: {
    ...base.use,
    baseURL: "https://app.runtimedrift.dev",
    // The local server's made-up owner is nobody there.
    storageState: undefined,
  },
  webServer: undefined,
})
