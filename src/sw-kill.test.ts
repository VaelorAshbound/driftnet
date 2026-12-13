import { afterEach, describe, expect, test, vi } from "vite-plus/test"

// DN-10 review: the emergency worker (ADR 0002, "Removing the worker"). It
// replaces a broken /sw.js on every phone, then removes itself and every
// cache. It must not reload the screens: in an emergency the reloaded page
// registers this same worker again, which would reload it again.
type Listener = (event: { waitUntil: (p: Promise<unknown>) => void }) => void

function fakeSelf() {
  const listeners = new Map<string, Listener>()
  const calls: string[] = []
  const self = {
    addEventListener: (type: string, fn: Listener) => listeners.set(type, fn),
    skipWaiting: () => {
      calls.push("skipWaiting")
      return Promise.resolve()
    },
    registration: {
      unregister: () => {
        calls.push("unregister")
        return Promise.resolve(true)
      },
    },
  }
  const caches = {
    keys: () => Promise.resolve(["serwist-precache-v2", "other"]),
    delete: (name: string) => {
      calls.push(`delete ${name}`)
      return Promise.resolve(true)
    },
  }
  return { self, caches, listeners, calls }
}

async function run(listener: Listener | undefined) {
  let pending: Promise<unknown> = Promise.resolve()
  listener?.({ waitUntil: (p) => (pending = p) })
  await pending
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe("src/sw-kill.ts", () => {
  test("takes over at once, then deletes every cache and unregisters", async () => {
    const fake = fakeSelf()
    vi.stubGlobal("self", fake.self)
    vi.stubGlobal("caches", fake.caches)
    await import("./sw-kill.ts")

    await run(fake.listeners.get("install"))
    expect(fake.calls).toEqual(["skipWaiting"])

    await run(fake.listeners.get("activate"))
    expect(fake.calls).toEqual([
      "skipWaiting",
      "delete serwist-precache-v2",
      "delete other",
      "unregister",
    ])
  })

  test("handles no fetches: requests go straight to the network", async () => {
    const fake = fakeSelf()
    vi.stubGlobal("self", fake.self)
    vi.stubGlobal("caches", fake.caches)
    await import("./sw-kill.ts")
    expect([...fake.listeners.keys()]).toEqual(["install", "activate"])
  })
})
