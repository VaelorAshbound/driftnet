import { expect, test } from "@playwright/test"
import type { BrowserContext, Page } from "@playwright/test"
import { SW_CSP } from "../src/lib/csp"
import { SECURITY_HEADERS } from "../src/server/security-headers"

// DN-10: the service worker in workerd, as the host serves it (ADR 0002).

test("/sw.js: the precache list, its own CSP, revalidated each time", async ({
  request,
}) => {
  const res = await request.get("/sw.js")
  expect(res.status()).toBe(200)
  expect(res.headers()["content-type"]).toMatch(/javascript/)
  // One policy, the worker's: the allow-nothing one from /* is replaced,
  // not joined (a worker's fetches follow its own script's CSP).
  const csp = res
    .headersArray()
    .filter((h) => h.name.toLowerCase() === "content-security-policy")
  expect(csp.map((h) => h.value)).toEqual([SW_CSP])
  for (const [name, value] of Object.entries(SECURITY_HEADERS))
    expect(res.headers()[name.toLowerCase()], name).toBe(value)
  expect(res.headers()["cache-control"]).toBe(
    "public, max-age=0, must-revalidate"
  )
  const code = await res.text()
  expect(code).not.toContain("__SW_MANIFEST")
  expect(code).toMatch(/"url":"\/assets\/[^"]+\.js","revision":null/)
})

test("the worker installs, activates and precaches the page's files", async ({
  page,
}) => {
  await page.goto("/")
  const scope = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    return registration.scope
  })
  expect(scope).toBe(new URL("/", page.url()).href)
  const scripts = await page.evaluate(() =>
    [...document.querySelectorAll("script[src]")].map(
      (s) => new URL((s as HTMLScriptElement).src).pathname
    )
  )
  expect(scripts.length).toBeGreaterThan(0)
  const cached = await page.evaluate(async () => {
    const urls: string[] = []
    for (const name of await caches.keys()) {
      const cache = await caches.open(name)
      for (const req of await cache.keys()) urls.push(new URL(req.url).pathname)
    }
    return urls
  })
  for (const path of [...scripts, "/favicon.svg"])
    expect(cached, path).toContain(path)
})

test("the precache is this build's; an older build's is deleted on activate", async ({
  page,
}) => {
  // An older build's precache, there before this worker installs, as on a
  // phone that last ran the previous deploy. After an XSS it could hold a
  // poisoned file (ADR 0002, "Security"). Two names: an older DN-32 build's,
  // and Serwist's default, which every phone from before DN-32 has.
  await page.addInitScript(() => {
    void caches.open(`driftnet-000000000000-precache-${location.origin}/`)
    void caches.open(`serwist-precache-v2-${location.origin}/`)
  })
  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready)
  // "ready" comes when the worker turns active, before its activate
  // handler has deleted the old precache: ask until one cache is left.
  await expect.poll(() => page.evaluate(() => caches.keys())).toHaveLength(1)
  const names = await page.evaluate(() => caches.keys())
  const origin = new URL(page.url()).origin
  expect(names).toEqual([
    expect.stringMatching(
      new RegExp(`^driftnet-[0-9a-f]{12}-precache-${origin}/$`)
    ),
  ])
  expect(names[0]).not.toContain("000000000000")
})

test("every URL in the precache list is served", async ({ request }) => {
  // One URL the host doesn't serve fails every install (review of PR #29).
  const code = await (await request.get("/sw.js")).text()
  const urls = [...code.matchAll(/"url":"([^"]+)"/g)].map((m) => m[1] ?? "")
  expect(urls.length).toBeGreaterThan(0)
  const statuses = await Promise.all(
    urls.map(async (url) => [url, (await request.get(url)).status()])
  )
  expect(statuses).toEqual(urls.map((url) => [url, 200]))
})

test("a worker that fails to install is reported", async ({ page }) => {
  // The worker's precache fetch of the icon 404s, as after a bad deploy.
  await page
    .context()
    .route("**/favicon.svg", (route) => route.fulfill({ status: 404 }))
  const reported = page.waitForRequest(
    (req) =>
      req.url().endsWith("/api/client-errors") &&
      req.postDataJSON()?.kind === "serviceworker"
  )
  await page.goto("/")
  expect((await reported).postDataJSON()).toEqual({
    kind: "serviceworker",
    message: "Service worker install failed",
    route: "/",
  })
})

type Registers = { swRegistered: Promise<void> }

/** The app registers /sw.js itself after every load (__root.tsx). If that call
 *  landed after a test's own registration, it would install /sw.js again over
 *  it (DN-35): `registered(page)` waits for it. */
const tellWhenRegistered = (context: BrowserContext) =>
  context.addInitScript(() => {
    const container = navigator.serviceWorker
    const register = container.register.bind(container)
    const app = window as unknown as { swRegistered: Promise<void> }
    let resolveRegistered = () => {}
    app.swRegistered = new Promise<void>((resolve) => {
      resolveRegistered = resolve
    })
    container.register = (...args) => {
      const result = register(...args)
      // Only the app's own script; the test's /sw.js?next is not the signal.
      if (String(args[0]) === "/sw.js")
        result.then(resolveRegistered, resolveRegistered)
      return result
    }
  })

const registered = (page: Page) =>
  page.evaluate(() => (window as unknown as Registers).swRegistered)

test("the emergency worker removes the worker and every cache", async ({
  page,
}) => {
  await tellWhenRegistered(page.context())
  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready)
  // Controlled, as on a phone with the app open: a kill worker without
  // skipWaiting would wait behind this page forever (ship check M2).
  await page.reload()
  expect(
    await page.evaluate(() => navigator.serviceWorker.controller !== null)
  ).toBe(true)
  const state = () =>
    page.evaluate(async () => ({
      registrations: (await navigator.serviceWorker.getRegistrations()).length,
      caches: (await caches.keys()).length,
    }))
  expect(await state()).toEqual({ registrations: 1, caches: 1 })
  await registered(page)
  // What a phone does on its next update check after an emergency deploy:
  // the same scope gets a new script, /sw-kill.js standing in for /sw.js.
  await page.evaluate(() =>
    navigator.serviceWorker.register("/sw-kill.js", { scope: "/" })
  )
  await expect.poll(state).toEqual({ registrations: 0, caches: 0 })
  // The next load reaches the network, with no worker in between.
  const next = await page.reload()
  expect(next?.status()).toBe(200)
  expect(next?.fromServiceWorker()).toBe(false)
  expect(
    await page.evaluate(() => navigator.serviceWorker.controller)
  ).toBeNull()
})

// DN-60: right after opening, the worker saves some twenty pages to read
// offline. A second each held the emergency worker up for eighteen.
test("the emergency worker doesn't wait for pages that are being saved", async ({
  page,
}) => {
  let saved = 0
  await page.context().route("**/*", async (route) => {
    const request = route.request()
    const { pathname } = new URL(request.url())
    if (request.serviceWorker() && !/\.\w+$/.test(pathname)) {
      saved += 1
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }
    await route.continue()
  })
  await tellWhenRegistered(page.context())
  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready)
  await registered(page)
  await expect.poll(() => saved).toBeGreaterThan(0)
  await page.evaluate(() =>
    navigator.serviceWorker.register("/sw-kill.js", { scope: "/" })
  )
  const left = () =>
    page.evaluate(
      async () =>
        [
          ...(await navigator.serviceWorker.getRegistrations()),
          ...(await caches.keys()),
        ].length
    )
  await expect.poll(left, { timeout: 10_000 }).toBe(0)
})

test("a new version waits while a page is open", async ({ page }) => {
  // An open screen keeps the build files it loaded, so the next version
  // must not take over under it (skipWaiting: false; ship check M1). A page
  // that runs the next version's code already lets it (DN-14, update.spec.ts),
  // unless another window is open, which may be older: so there is one here.
  await tellWhenRegistered(page.context())
  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  const other = await page.context().newPage()
  await other.goto("/")
  await registered(other)
  const after = await page.evaluate(async () => {
    // Fail with a clear message, not the 30 s test timeout, if the app
    // stops registering its worker.
    await Promise.race([
      (window as unknown as { swRegistered: Promise<void> }).swRegistered,
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("the app never registered /sw.js")),
          5000
        )
      ),
    ])
    // The next deploy's worker, as a phone's update check finds it: same
    // scope, a script the browser hasn't seen.
    const reg = await navigator.serviceWorker.register("/sw.js?next", {
      scope: "/",
    })
    const next = reg.installing
    if (next)
      await new Promise<void>((resolve) => {
        const settled = () => next.state !== "installing"
        if (settled()) resolve()
        next.addEventListener("statechange", () => settled() && resolve())
      })
    // Time a worker with skipWaiting would take to activate.
    await new Promise((resolve) => setTimeout(resolve, 1000))
    const path = (w: ServiceWorker | null | undefined) =>
      w ? new URL(w.scriptURL).pathname + new URL(w.scriptURL).search : null
    return {
      waiting: path(reg.waiting),
      active: path(reg.active),
      controller: path(navigator.serviceWorker.controller),
    }
  })
  expect(after).toEqual({
    waiting: "/sw.js?next",
    active: "/sw.js",
    controller: "/sw.js",
  })
})

test("on a controlled page, pages and /api come from the network, never the worker", async ({
  page,
}) => {
  // Pages carry a fresh CSP nonce each time and are no-store; a worker that
  // served them from a cache would reuse an old nonce (ADR 0002). The page
  // that installs the worker isn't controlled (clientsClaim is off): the
  // next load is.
  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready)
  const first = await page.reload()
  expect(
    await page.evaluate(() => navigator.serviceWorker.controller !== null)
  ).toBe(true)
  const second = await page.reload()
  const nonce = (res: typeof first) =>
    /'nonce-([A-Za-z0-9_-]+)'/.exec(
      res?.headers()["content-security-policy"] ?? ""
    )?.[1]
  expect(first?.fromServiceWorker()).toBe(false)
  expect(second?.fromServiceWorker()).toBe(false)
  expect(nonce(second)).toMatch(/^[A-Za-z0-9_-]{22}$/)
  expect(nonce(second)).not.toBe(nonce(first))
  const api = page.waitForResponse((r) => r.url().endsWith("/api/health"))
  await page.evaluate(() => fetch("/api/health").then((r) => r.status))
  expect((await api).fromServiceWorker()).toBe(false)
})
