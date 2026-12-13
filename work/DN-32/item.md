---
id: DN-32
title: "F7b: Service worker hardening before the second deploy"
phase: backlog
priority: high
parent: DN-3
origin: DN-10
created: 2026-12-13T18:36:23Z
updated: 2026-12-13T18:36:23Z
---

Origin: DN-10 ship check (/ship, 2026-12-13) and the phone checks. Must merge **before the second deploy** (the first one that updates an installed worker).

## Description
Harden the service worker from DN-10 and fix what the phone checks found.

## Acceptance criteria
- [ ] Precache named per build (`cacheId` with a build id); old precaches deleted on activate. Security audit Medium: after a page XSS, a poisoned precache entry outlives the fix.
- [ ] ADR 0002 incident rule: after a suspected XSS, the first deploy is `DRIFTNET_SW_KILL=1`, with `Clear-Site-Data` on pages during that deploy.
- [ ] e2e on a controlled page: pages and `/api` never come from the worker (`fromServiceWorker` false, fresh nonce). Catches cache-first HTML (M3).
- [ ] e2e update path: a second worker waits while a page is open. Catches `skipWaiting: true` (M1).
- [ ] Kill e2e on a controlled page (with reload). Catches a kill worker without `skipWaiting` (M2).
- [ ] `pnpm live-check` fetches every precache URL from production.
- [ ] Light mode: the strip behind the Android gesture bar is navy on a white page (Chrome WebAPK). Find the cause in Chrome docs and fix it.
- [ ] ADR 0002 records the owner's choice: Driftnet runs as a Chrome WebAPK, not a Brave shortcut (and the HyperOS home-screen-shortcuts permission).
- [ ] Nits: misplaced `parseOrigin` JSDoc in `scripts/live-check.ts`; false "install failed" report when a worker is replaced mid-install; owner's call on moving `docs/device-xiaomi-17-ultra.md` to `private/`.

## Open decision (owner)
Installed-app measurements (standalone safe areas, refresh rate): `/dev/device` returns 404 in production. Recommended: a production page that only shows the phone's own readings and sends nothing. Alternative: wait for sign-in (DN-17).

## Optional
- `navigate` request rule so page loads don't wake the worker; first prove the update check still runs.

## Verification
- [ ] `pnpm check:full`; each new e2e fails on its mutation (M1, M2, M3)
- [ ] After the deploy: `pnpm live-check`, phone shows one ACTIVATED registration and the gesture strip matches the page in both themes

## Dependencies
DN-10
