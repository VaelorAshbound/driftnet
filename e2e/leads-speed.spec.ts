import type { AddressInfo } from "node:net"
import { expect } from "@playwright/test"
import { newId } from "../src/lib/ids"
import { serveCompressed } from "../scripts/lib/compressed"
import { test as own } from "./support/own-app"

const test = own.extend<{ port: number }>({
  port: async ({ app: { origin } }, use) => {
    const server = await serveCompressed(0, Number(new URL(origin).port))
    await use((server.address() as AddressInfo).port)
    server.close().closeAllConnections()
  },
})
test.use({ leadsOf: "speed" })

/** It took 1.0 to 1.3 s when the list asked for its leads itself, and takes
 *  0.24 s since they come with the page (ADR 0017). */
const LIMIT_MS = 900

// DN-98: the visit the owner makes every day. The first one is Lighthouse's
// (lighthouserc.cjs), which starts without a service worker.
test("a return visit to Leads on a slow phone: they are there in a moment", async ({
  browser,
  app: { signedIn },
  port,
}) => {
  const context = await browser.newContext({
    baseURL: `http://localhost:${port}`,
    storageState: signedIn,
    viewport: { width: 412, height: 869 },
  })
  const page = await context.newPage()
  await page.goto("/leads")
  await page.evaluate(
    async (entries) => {
      for (const json of entries)
        await fetch("/api/rpc/leads/lead/add", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ json }),
        })
    },
    Array.from({ length: 25 }, (_, nth) => ({
      entryId: newId<"Entry">(),
      name: `Example ${nth}`,
      note: "Orders by phone only. The site has no way to book.",
    }))
  )
  // The service worker has the app's files from here on.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true)

  const chrome = await context.newCDPSession(page)
  await chrome.send("Network.enable")
  await chrome.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: 1_600_000 / 8,
    uploadThroughput: 750_000 / 8,
  })
  await chrome.send("Emulation.setCPUThrottlingRate", { rate: 4 })
  const drawn = async () => {
    await page.goto("/leads")
    const newest = page.getByRole("heading", { name: "Example 24" })
    await expect(newest).toBeVisible()
    return page.evaluate(
      () =>
        new Promise<number>((done) => {
          new PerformanceObserver((list) => {
            const last = list.getEntries().at(-1)
            if (last) done(Math.round(last.startTime))
          }).observe({ type: "largest-contentful-paint", buffered: true })
        })
    )
  }
  // The best of three: another program at work isn't our page.
  const took = [await drawn(), await drawn(), await drawn()]
  test.info().annotations.push({ type: "ms", description: took.join(", ") })
  expect(Math.min(...took)).toBeLessThan(LIMIT_MS)
})
