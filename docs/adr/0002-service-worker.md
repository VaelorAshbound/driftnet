# ADR 0002: How the service worker is built and what it caches

Status: accepted (DN-10, 2026-12-13)

## Context

SPEC-foundation §2 wants an installable PWA: a service worker that caches the
app shell, and later (F20) the last-loaded screens readable offline. DN-9 adds
Web Push to the same worker.

The app builds with Vite+ (Vite 8, Rolldown) through TanStack Start and Void
in framework mode. One `vp build` runs several Vite environments (client, SSR,
the Worker). Pages carry a strict CSP with a fresh nonce per request and are
sent `Cache-Control: private, no-store` (DN-6).

## Options

1. **`@serwist/vite` 9.6.0.** Tried in a scratch worktree (spike, DN-10 log).
   It builds, but it writes `sw.js` to `dist/`, outside `dist/client`, where
   the host doesn't serve it. With `swDest: "client/sw.js"` and the plugin
   limited to the client environment, the build log lists the file, yet it
   is gone from `dist/client` after the build. Making it work would mean
   fighting the plugin's output paths on every Start or Void upgrade.
2. **`vite-plugin-pwa` 2.0.0.** Not tried. It generates the worker with
   `workbox-build` in the same way, so the same environment problem is
   expected, with a larger dependency tree (Workbox, Babel, Terser).
3. **A hand-written worker with no library.** No dependencies, but we would
   re-implement precaching with revisions, cleanup of old caches, and update
   handling: easy to get subtly wrong.
4. **Serwist's runtime (`serwist`) plus a small build plugin of our own.**
   Chosen.

## Decision

- `src/sw.ts` uses the `Serwist` class from `serwist` 9.6.0 (runtime only,
  3 packages: `serwist`, `@serwist/utils`, `idb`; no install scripts).
- `scripts/lib/service-worker.ts` is a Vite plugin for the client environment
  only. In `generateBundle` it runs a nested Vite build of `src/sw.ts` as one
  classic script (IIFE, minified), puts the precache list in place of
  `self.__SW_MANIFEST`, and adds the result to the client output as `/sw.js`.
  A second chunk in the client build is not possible: Start's client build
  allows one entry ("multiple entries detected").
- Precache list: every hashed `assets/` file of that build (URL only, no
  revision needed) and every public file with a content hash as revision,
  except `_headers`, `robots.txt` and the worker itself. Pages are never
  precached.
- `skipWaiting: false`, `clientsClaim: false`: a new worker waits until the
  app is closed, so an open screen never loses the build files it still
  needs. The shell (DN-14) adds an "update ready, reload" prompt.
- The app registers `/sw.js` (scope `/`) in production builds only
  (`src/routes/__root.tsx`). A failed registration is an unhandled rejection,
  which the error reporter (DN-20) sends to the server.

## Security

- `/sw.js` is a static file. `public/_headers` gives it the shared security
  headers and its own CSP, `default-src 'none'; connect-src 'self'`
  (`SW_CSP`). A worker's own fetches follow its script's CSP, and the
  allow-nothing policy that every other static file gets would block
  precaching. The rule detaches (`!`) that policy and comes after `/*`;
  otherwise Cloudflare joins both policies (checked: with the detach
  removed, both e2e tests in `e2e/service-worker.spec.ts` fail).
- Workers static assets serve `/sw.js` with
  `Cache-Control: public, max-age=0, must-revalidate`, and browsers check the
  worker script for updates past the HTTP cache by default.

## Caching strategy for F20 (offline, read-only)

Not built yet; this is the plan the worker is shaped for:

- **Navigations:** network first. Only when the network fails, the worker
  answers with the last good copy of that URL from a device-local cache,
  with the CSP header it came with. A stored copy reuses its nonce, which is
  why pages are `no-store` today. The risk of a reused nonce is new markup
  that carries it; a replayed copy is byte-for-byte what the server sent, and
  offline nothing new enters the page. F20 changes the `no-store` comment in
  `__root.tsx` and its test on purpose, not silently.
- **Data:** the screens' read-only API calls (GET) network first, cache as
  fallback, each entry capped in age and count.
- **Writes:** never cached, never queued: offline, the app shows the screen
  read-only and says so.
- **Personal data in the cache:** cleared on sign-out (Better Auth, later),
  and caches are named per build so old ones are removed.

## Installability check

Lighthouse 12 removed the PWA category, and `@lhci/cli` 0.17 ships
Lighthouse 13, so Lighthouse can no longer report "installable". The
replacement is a Playwright check through the Chrome DevTools Protocol
(`Page.getInstallabilityErrors` must return no errors), added with the
manifest in DN-10.

## Consequences

- One runtime dependency in the worker, none in the page bundle. The worker
  is 31 kB (10 kB gzip), fetched once in the background after the first
  page load; it is not part of the per-route JS budget.
- `vp build` runs a second, small Vite build inside the client build
  (about a second).
- The plugin is ours to keep working across Vite and Start upgrades; its unit
  tests (`scripts/lib/service-worker.test.ts`) and the e2e spec catch a
  missing worker, a missing list or a wrong CSP.
