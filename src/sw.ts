// DN-10: the service worker, served as /sw.js. scripts/lib/service-worker.ts
// bundles it and puts the build's precache list where the placeholder is.
// ADR docs/adr/0002-service-worker.md: what it caches now and later (F20).
import { type PrecacheEntry, Route, Serwist } from "serwist"
import { answerNavigation, keeper } from "./sw-kept.ts"
import {
  type Clients,
  type Shown,
  notificationFor,
  openFromNotification,
} from "./sw-push.ts"
import { answerPage } from "./sw-update.ts"

type Extendable = { waitUntil(work: Promise<unknown>): void }
type PushEvent = Extendable & { data: { json(): unknown } | null }
type MessageEvent = Extendable & Parameters<typeof answerPage>[0]
type ClickEvent = Extendable & {
  notification: { data: unknown; close(): void }
}

// Only what this file reads. The WebWorker lib's types would clash with the
// DOM lib in the one tsconfig.
declare const self: {
  navigator: { onLine: boolean }
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  __SW_CACHE_ID: string
  location: { origin: string }
  registration: {
    scope: string
    waiting: object | null
    unregister(): Promise<boolean>
    showNotification(title: string, options: Shown["options"]): Promise<void>
  }
  clients: Clients & Parameters<typeof answerPage>[2]["clients"]
  skipWaiting(): Promise<void>
  addEventListener(type: "push", fn: (event: PushEvent) => void): void
  addEventListener(type: "message", fn: (event: MessageEvent) => void): void
  addEventListener(
    type: "notificationclick",
    fn: (event: ClickEvent) => void
  ): void
}

// Web Push (DN-9, ADR 0001), before Serwist's listeners as its docs ask.
// Every push shows a notification: Chrome requires one (userVisibleOnly).
self.addEventListener("push", (event) => {
  const { title, options } = notificationFor(event.data)
  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  event.waitUntil(
    openFromNotification(
      self.clients,
      self.location.origin,
      event.notification.data
    )
  )
})

// The build puts the list here, once (scripts/lib/service-worker.ts).
const files = self.__SW_MANIFEST ?? []

// "driftnet-" and an id new each build (scripts/lib/service-worker.ts), so a
// new version never reuses an old precache: after an XSS, a file a script
// wrote into the cache can't outlive the fix (ADR 0002).
const cacheName = `${self.__SW_CACHE_ID}-precache-${self.registration.scope}`

// What can be read offline (DN-26, ADR 0013): beside the build's own files, so
// it goes when they go.
const kept = keeper({
  open: () => caches.open(cacheName),
  files,
  isReplaced: () => Boolean(self.registration.waiting),
})

// A page asks whether its code is this build's (DN-14, ADR 0002). Serwist
// itself hears SKIP_WAITING, when you tap Update.
self.addEventListener("message", (event) => {
  event.waitUntil(
    Promise.all([answerPage(event, files, self), kept.hear(event)])
  )
})

const serwist = new Serwist({
  // The app's hashed build files and public files (icons, manifest). Its
  // pages come later, when somebody is signed in (sw-kept.ts).
  precacheEntries: files,
  // On activate, deletes every other precache of this scope: the older
  // builds' (and older Serwist versions').
  precacheOptions: {
    // Not `cacheId`: Serwist 9.6 names the precache before applying it.
    cacheName,
    cleanupOutdatedCaches: true,
  },
  // API calls never wake the worker: the browser sends them straight to
  // the network (Static Routing API; ignored where unsupported). Pages stay
  // with the worker, for when there is no network.
  requestRules: [
    { condition: { urlPattern: { pathname: "/api/*" } }, source: "network" },
  ],
  // A new version waits while the app is open, so an open screen never asks
  // for build files the new version has removed. The page offers it, and
  // one tap changes over (foundation/ui/update.ts).
  skipWaiting: false,
  clientsClaim: false,
  disableDevLogs: true,
})

// With a connection a page load never passes here.
serwist.registerRoute(
  new Route(
    ({ request }) => request.mode === "navigate" && !self.navigator.onLine,
    ({ request }) =>
      answerNavigation(request, { page: kept.page, clear: removeEverything })
  )
)

async function removeEverything(): Promise<void> {
  for (const name of await caches.keys()) await caches.delete(name)
  await self.registration.unregister()
}

serwist.addEventListeners()
