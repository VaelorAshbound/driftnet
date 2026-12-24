import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite-plus"
import { playwright } from "vite-plus/test/browser-playwright"
import {
  emulateMedia,
  moveMouse,
  pressDown,
  reduceTransparency,
  release,
  safeAreaInsets,
  touchDrag,
} from "./test/browser/commands.ts"
import { classTables } from "./scripts/lib/class-tables.ts"
import base from "./vite.config.ts"

// pnpm test:browser (DN-13): components drawn by real Chromium with the
// app's stylesheet, so axe and the contrast test see what the owner sees
// (gotchas: axe without the app CSS passes CSS-only failures). Too slow for
// check:task's 90 s, so check:full and CI run it (CONSTRAINTS.md). The
// phone's size and pixel density (tokens.md, Contrast, measured).
export default defineConfig({
  ...base,
  plugins: [
    tailwindcss(),
    classTables(),
    react({
      compiler: { logDiagnostics: true, panicThreshold: "all_errors" },
    }),
  ],
  // Bundled before the run, not mid-run: a dependency first met by a test
  // makes Vite reload the page and that file fails (gotchas, Vite+).
  optimizeDeps: {
    include: [
      "axe-core",
      "@base-ui/react/alert-dialog",
      "@base-ui/react/button",
      "@base-ui/react/drawer",
      "@base-ui/react/input",
      "@base-ui/react/merge-props",
      "@base-ui/react/separator",
      "@base-ui/react/toast",
      "@base-ui/react/use-render",
      "@orpc/client",
      "@orpc/client/fetch",
      "@phosphor-icons/react",
      "@simplewebauthn/browser",
      "@tanstack/react-router",
      "class-variance-authority",
      "cn/engine",
      "react-dom/server",
    ],
  },
  test: {
    include: [
      "src/**/*.browser.test.{ts,tsx}",
      "test/browser/**/*.browser.test.{ts,tsx}",
    ],
    setupFiles: ["test/browser/setup.ts"],
    browser: {
      enabled: true,
      headless: true,
      // Drawn in software, as CI has no graphics card. At density 2 that lets
      // sharp wallpaper lines through the glass's blur, so contrast on glass
      // reads a little low here (tokens.md, "To measure again").
      provider: playwright({ contextOptions: { deviceScaleFactor: 2 } }),
      viewport: { width: 400, height: 869 },
      instances: [{ browser: "chromium" }],
      commands: {
        emulateMedia,
        moveMouse,
        pressDown,
        reduceTransparency,
        release,
        safeAreaInsets,
        touchDrag,
      },
    },
  },
})
