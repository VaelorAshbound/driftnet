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
  `self.__SW_MANIFEST` and a new cache id in place of `self.__SW_CACHE_ID`,
  and adds the result to the client output as `/sw.js`.
  A second chunk in the client build is not possible: Start's client build
  allows one entry ("multiple entries detected").
- Precache list: every hashed `assets/` file of that build (URL only, no
  revision needed), and from `public/` only an allowlist (`favicon.svg`,
  `manifest.webmanifest`, `icons/`) with a content hash as revision. One URL
  the host doesn't serve (`_redirects`, a dotfile) fails every install, so
  it is never a denylist; an e2e test fetches every URL in the list. A
  public file under `assets/` is a build error: it would be listed twice
  and get the year-long cache. Pages are never precached.
- Each build names its precache anew: `driftnet-<12 random hex>-precache-<scope>`
  (DN-32). On activate, `cleanupOutdatedCaches` deletes every other cache of
  the scope whose name contains `-precache-`: older builds' and older
  Serwist versions'. Set as `precacheOptions.cacheName`, not `cacheId`:
  Serwist 9.6 names the precache before it applies `cacheId`, so `cacheId`
  never reaches it. Cost: each deploy fills a new precache, about 590 kB
  on the wire on a first install (170 kB measured in DN-14, and 420 kB more
  for the icon of DN-42). At an update, build files whose names didn't change
  come from the browser's own cache; the icons are all downloaded again
  (468 kB, measured): DN-43.
- API calls (`/api/*`) never wake the worker: a Static Routing rule
  (`requestRules`, `InstallEvent.addRoutes`) sends them straight to the
  network where the browser supports it. Pages stay with the worker, for
  F20.
- `skipWaiting: false`, `clientsClaim: false`: a new worker waits while the
  app is open, so an open screen never loses the build files it still
  needs. "Updates", below, says how it takes over.
- The app registers `/sw.js` (scope `/`, `updateViaCache: "none"`) in
  production builds only (`src/modules/foundation/ui/service-worker.ts`,
  called from `src/routes/__root.tsx`). `register()` resolves before the
  worker installs, so a failed install never rejects. The page watches the
  installing worker: one that turns `redundant` without having installed
  is reported to `/api/client-errors` (kind `serviceworker`, logged as
  `client.error.reported`), and so is a failed registration.

## Updates (DN-14)

Pages come from the network, so after a deploy the page you open is the new
version already; only the worker behind it is still the old one. A prompt for
every waiting worker would announce a version you are looking at. So the page
asks the waiting worker whether its code is that build's, and names its entry
file: that name changes with any of the app's code, and stays when only the
server changed (`src/sw-update.ts`, `src/modules/foundation/ui/update.ts`).

- **The page is older:** a toast, "A new version is ready", with Update. It is
  offered once per version and stays until it is closed. A tap checks the
  connection first (without one the old version would be gone and the new one
  out of reach), lets the worker take over and reloads that page, once. The
  page never reloads by itself, and closing the toast changes nothing.
- **The page is current:** not a word. The worker takes over at once, unless
  another window is open, which may still need the old files; then it waits,
  and is asked again when you come back to the page.
- **A worker that waited before the page opened** may be older than the page,
  and would answer no. So the page looks for its own version first, and asks
  nobody while one is installing.
- **No answer in 5 seconds** (a rollback to a worker from before this): the
  toast.
- The browser looks for a new worker only when a page loads, and an app kept
  in Android's recents never loads one. So the page looks when you come back
  to it, every 10 minutes at most. Refresh, the pull or the button, looks at
  once, and offers a version again whose toast you closed.
  Refresh and Update give up after ten seconds without an answer. A look can
  get lost while the server is there, and every later one then waits for it:
  if `HEAD /sw.js` is answered, Refresh goes on without it.
- The toasts are a file of their own, loaded after the page (14 kB). If it
  doesn't arrive, there is no prompt, and the app works as before.

Tested in `e2e/update.spec.ts` against a server that deploys a next version:
offered, one tap, one reload; ignored; opened with the new version in it; two
windows, old and new; two versions in a row; no connection. And by hand with two real builds, one after the other.

## Security

- `/sw.js` is a static file. `public/_headers` gives it the shared security
  headers and its own CSP, `default-src 'none'; connect-src 'self';
  img-src 'self'` (`SW_CSP`; `img-src` since DN-9: notification icons load
  under it). A worker's own fetches follow its script's CSP, and the
  allow-nothing policy that every other static file gets would block
  precaching. The rule detaches (`!`) that policy and comes after `/*`;
  otherwise Cloudflare joins both policies (checked: with the detach
  removed, both e2e tests in `e2e/service-worker.spec.ts` fail).
- A page script can write into any cache of the origin. After an XSS, a
  poisoned file in the precache would be served by the worker until the
  entry changes, so a fix that left the file list as it was (a header, a
  server-only change) would not remove it. The precache is named per build,
  random rather than a hash of the list, so the next deploy's worker fills
  a new cache and deletes the old one on activate (DN-32; security audit
  of DN-10, Medium).
- Workers static assets serve `/sw.js` with
  `Cache-Control: public, max-age=0, must-revalidate`, and browsers check the
  worker script for updates past the HTTP cache by default.

## Removing the worker

Deleting `/sw.js` doesn't uninstall it: an update check that gets a 404
keeps the installed worker. Every build therefore also ships the emergency
worker, `/sw-kill.js` (`src/sw-kill.ts`): it takes over at once, deletes
every cache and unregisters itself. It has no fetch handler, so every
request after it goes to the network. It doesn't reload the open screens:
the next navigation reaches the network anyway (on an installed app:
swipe it away and reopen once).

1. Emergency deploy, owner approval: `DRIFTNET_SW_KILL=1` on the deploy
   command builds the kill worker as `/sw.js`. Each phone's next update
   check (on navigation) installs it and removes everything. Checked with
   `DRIFTNET_SW_KILL=1 vp build` (`/sw.js` equals `/sw-kill.js`); on the
   first real use, confirm the deploy's build sees the variable. Tested:
   `e2e/service-worker.spec.ts` puts the kill worker over the real one, on
   a page it controls, and finds no registration and no cache left, and
   the next load comes from the network.
2. In the same build, every page the Worker answers also sends
   `Clear-Site-Data: "cache", "storage"` (DN-32; `src/server/entry.ts`,
   from `__DRIFTNET_SW_KILL__` in `vite.config.ts`). It needs no working
   JavaScript and no worker update: "storage" removes service workers,
   the Cache API and IndexedDB; "cache" the HTTP cache. Cookies stay, so
   the owner stays signed in. `/api` answers don't send it. Checked on a
   local emergency build: `/` sends it, `/api/health` doesn't, `/sw.js`
   is the kill worker; a normal build sends it nowhere.
3. Fix forward, then deploy a normal build: the page registers the fixed
   `/sw.js` again. `pnpm live-check` fails while `/sw.js` is the
   emergency worker or any answer still sends `Clear-Site-Data`, and the
   build warns, so a leftover `DRIFTNET_SW_KILL` can't ship unnoticed.

**Incident rule (DN-32):** after a suspected XSS, the first deploy is an
emergency one (`DRIFTNET_SW_KILL=1`), with the fix or before it. A script
that ran in the page could write into the precache and any other cache;
the kill worker and `Clear-Site-Data` remove both, and the next normal
deploy precaches into a cache with a new name (Security). Then fix
forward as in step 3. Revoke sessions separately if the XSS could have
acted as the owner.

The rule F20 must keep: navigations go to the network first, so a fix can
always reach the phone. And the incident rule depends on pages coming from
the network: browsers ignore `Clear-Site-Data` on a response the worker
answers (Clear Site Data spec, "Service workers"). Before F20 lets the
worker answer page loads, check that header still clears a phone the worker
controls (DN-32 review).

## Known limits

- A deploy between a phone fetching `/sw.js` and fetching its precache list
  can 404 that list (Cloudflare serves only the current version's files):
  the install fails, is reported, and the next visit tries again. With
  gradual deployments (two versions live) this would hit random installs,
  unless version affinity is on.
- The page starts watching for updates only once the app has started, so a
  failed *update* checked before that (on a return visit) may go
  unreported. The old worker keeps running, so nothing breaks; reporting
  from inside the worker would close the gap if it ever matters.
- A second window that stays on the old version, after the first one updated,
  has lost its build files on the server and in the cache. The next screen it
  opens for the first time makes the router reload that page.
- A new worker may take over only once the old one has finished what it is
  doing, `skipWaiting()` or not. Chromium can believe it is busy for minutes
  after a window closed on a loaded machine (1 in 100 runs, measured). Update
  waits 3 seconds at most, then reloads: the new version comes from the network
  anyway. The quiet takeover happens later.
- Two windows that both run the new version (the installed app and a tab) keep
  the old worker, its push code included, until one of them closes and you come
  back to the other. Nothing says so.
- If the toasts' file fails to load once, that page shows no toasts until it is
  reloaded. A toast must never be the only way to do something.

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
replacement is `e2e/install.spec.ts`: `Page.getInstallabilityErrors`
through the Chrome DevTools Protocol must return no errors. It runs in full
Chromium (`channel: "chromium"`, new headless mode) with a profile on disk:
Playwright's default headless shell skips the install checks and always
answers "no errors", and a normal test context is incognito, which blocks
install by itself. Checked: with `"display": "browser"` the test fails with
`manifest-display-not-supported`.

The test checks Chromium's install rules, not what Brave on Android does
with them. Only Chrome is known to build a real installed app (a WebAPK:
in the app drawer, themed icon, manifest updates picked up). Brave most
likely adds a home-screen shortcut with a Brave badge instead, which keeps
the icons and manifest from install day (web.dev "WebAPKs"; unconfirmed on
Brave 158). The DN-10 phone check records what Brave does. If it is a
shortcut: install from Chrome once (the app then runs on its own; browsing
stays in Brave), or reinstall after the design (DN-12) changes the icons.
Installed from Chrome, the app runs in Chrome's profile, not Brave's: the
owner signs in again there, push (DN-9) goes through Chrome (Brave's
"Google services for push messaging" setting no longer matters), Brave
Shields don't apply, and links to the app's site may open the app even
with Brave as the default browser (unverified).

**Owner's choice (2026-12-13, DN-10 phone check): Driftnet runs as a
Chrome WebAPK, not a Brave shortcut.** On the Xiaomi (HyperOS 4), Brave's
Install did nothing at first: HyperOS turns a browser's "Home screen
shortcuts" permission off by default (App info > Other permissions), and
the dialog closes without a message. With it on, Brave added a shortcut
that opens standalone but is not an app (not in Settings > Apps or
launcher search). Installed from Chrome, Driftnet is a WebAPK: in
Settings > Apps, in launcher search, standalone. Its Android
notifications start off (DN-9 asks), and "Pause app activity if unused"
is on, which can stop notifications.

**Gesture bar strip (DN-32):** in the installed app, the strip behind
Android's gesture bar always shows the manifest's `background_color`
(`#07070b`, near black; `#0b1020` until DN-13), in light mode too, under a white page. A Chrome
regression since M155 (Chromium issue 575053132, open): the WebAPK's
window background ignores night mode, the page isn't drawn behind the
bar in standalone mode, and `theme-color` only colours the handle. No
manifest or page setting fixes it; a light `background_color` only moves
the mismatch to dark mode (and makes the launch splash light). Recheck
on each Chrome update; the flag `web-app-short-edges-cutout-mode`
("standalone also enabled") fixes it on one phone but is off by default.
The owner keeps it on (2026-12-14): the app then draws under the status
bar, camera and gesture bar, so the page's margin is at least
`env(safe-area-inset-*)`
(DN-34; readings in `docs/device-xiaomi-17-ultra.md`).
The served icons' safe zones are checked on the pixels (maskable: 80%
circle; monochrome: Android's 66/108 adaptive-icon zone), and
`scripts/lib/icons.lock.json` ties the PNGs to the drawing (`pnpm icons`).

## Consequences

- One runtime dependency in the worker, none in the page bundle. The worker
  is 31 kB (10 kB gzip), fetched once in the background after the first
  page load; it is not part of the per-route JS budget.
- `vp build` runs a second, small Vite build inside the client build
  (about a second).
- The plugin is ours to keep working across Vite and Start upgrades; its unit
  tests (`scripts/lib/service-worker.test.ts`) and the e2e spec catch a
  missing worker, a missing list or a wrong CSP.
