import { defineConfig } from "void/config"

export default defineConfig({
  worker: {
    compatibility_date: "2026-12-07",
    compatibility_flags: ["nodejs_compat"],
  },
  cloudflare: {
    name: "driftnet",
    // Hono answers /api/* in front of TanStack Start (src/server.ts).
    // Without this, Void uses Start's default entry and the file is ignored
    // (gotchas, "Void + TypeScript").
    main: "./src/server.ts",
    // No second address: the app lives only at app.runtimedrift.dev (added in
    // DN-6). Declared before any secret exists so Void never has to guess
    // them (gotchas, "Cloudflare auth").
    workers_dev: false,
    preview_urls: false,
  },
})
