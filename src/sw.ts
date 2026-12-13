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
  precacheOptions: { cleanupOutdatedCaches: true },
  // A new version waits until the app is closed, so an open screen never
  // asks for build files the new version has removed. The shell (DN-14)
  // adds an "update ready" prompt.
  skipWaiting: false,
  clientsClaim: false,
  disableDevLogs: true,
})

serwist.addEventListeners()
