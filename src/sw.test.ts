import { afterEach, describe, expect, test, vi } from "vite-plus/test"

// DN-10: the service worker's settings (ADR 0002). Serwist itself is mocked:
// what matters here is what we ask of it. e2e/service-worker.spec.ts runs the
// real worker in the browser.
const created = vi.hoisted(() => ({
  options: undefined as unknown,
  listening: false,
}))
vi.mock("serwist", () => ({
  Serwist: class {
    constructor(options: unknown) {
      created.options = options
    }
    addEventListeners() {
      created.listening = true
    }
  },
}))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe("src/sw.ts", () => {
  test("precaches the build's list, leaves /api/ to the network, waits to take over", async () => {
    const list = [{ url: "/assets/a.js", revision: null }]
    vi.stubGlobal("self", { __SW_MANIFEST: list })
    await import("./sw.ts")
    expect(created.options).toEqual({
      precacheEntries: list,
      precacheOptions: { cleanupOutdatedCaches: true },
      requestRules: [
        {
          condition: { urlPattern: { pathname: "/api/*" } },
          source: "network",
        },
      ],
      skipWaiting: false,
      clientsClaim: false,
      disableDevLogs: true,
    })
    expect(created.listening).toBe(true)
  })
})
