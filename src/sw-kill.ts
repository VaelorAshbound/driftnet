// DN-10: the emergency service worker (ADR 0002, "Removing the worker").
// Built as /sw-kill.js on every build; an emergency deploy serves it as
// /sw.js (DRIFTNET_SW_KILL=1), so every phone's next update check installs
// it. It takes over at once, deletes every cache and unregisters itself.
// No fetch handler: from then on every request goes to the network. It
// doesn't reload the open screens: the reloaded page would register /sw.js
// (this file, during an emergency) again, and reload again, forever.

type Lifecycle = { waitUntil: (work: Promise<unknown>) => void }

// Only what this file reads (the WebWorker lib clashes with the DOM lib).
declare const self: {
  addEventListener: (
    type: "install" | "activate",
    fn: (e: Lifecycle) => void
  ) => void
  skipWaiting: () => Promise<void>
  registration: { unregister: () => Promise<boolean> }
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener("activate", (event) => {
  event.waitUntil(removeEverything())
})

async function removeEverything(): Promise<void> {
  for (const name of await caches.keys()) await caches.delete(name)
  await self.registration.unregister()
}

export {}
