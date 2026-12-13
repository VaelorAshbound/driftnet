// DN-10: the service worker, served as /sw.js. scripts/lib/service-worker.ts
// bundles it and puts the build's precache list where the placeholder is.
// ADR docs/adr/0002-service-worker.md: what it caches now and later (F20).
import { type PrecacheEntry, Serwist } from "serwist"

// Only what this file reads. The WebWorker lib's types would clash with the
// DOM lib in the one tsconfig.
declare const self: { __SW_MANIFEST: (PrecacheEntry | string)[] | undefined }

const serwist = new Serwist({
  // The app's hashed build files and public files (icons, manifest). No
  // pages: they are no-store, and each carries its own CSP nonce.
  precacheEntries: self.__SW_MANIFEST,
  // Removes precaches left by older Serwist versions. Entries this build
  // dropped are removed on activate anyway. F20: runtime cache names must
  // not contain "-precache-", or this deletes them.
  precacheOptions: { cleanupOutdatedCaches: true },
  // API calls never wake the worker: the browser sends them straight to
  // the network (Static Routing API; ignored where unsupported). Pages stay
  // with the worker for F20's offline fallback.
  requestRules: [
    { condition: { urlPattern: { pathname: "/api/*" } }, source: "network" },
  ],
  // A new version waits until the app is closed, so an open screen never
  // asks for build files the new version has removed. The shell (DN-14)
  // adds an "update ready" prompt.
  skipWaiting: false,
  clientsClaim: false,
  disableDevLogs: true,
})

serwist.addEventListeners()
