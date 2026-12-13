### 2026-12-12T12:45:58Z
Created.

### 2026-12-13T06:18:31Z
From DN-6 review (PR #21): the service worker script gets the allow-nothing CSP (public/_headers /* for a static /sw.js, NO_CONTENT_CSP from the Worker entry otherwise), and a worker's own CSP governs its fetches. Add a /sw.js rule to public/_headers: '! Content-Security-Policy' then 'Content-Security-Policy: default-src 'none'; connect-src 'self'; script-src 'self'' (plus whatever the chosen tool's precache needs), with an e2e check that the worker installs and fetches.

### 2026-12-13T11:14:22Z
From DN-7: measure installed (standalone) insets and the refresh rate with power saving OFF (DN-7's 60 Hz was in power-saving mode). Test install in Brave (owner's browser).

### 2026-12-13T11:16:35Z
Owner wants the app to use the phone's and Android 17's features as far as the web allows (HyperOS-only APIs are out of reach for a PWA). Proposal: extend /dev/device with a capability report (installed, Brave): Badging API, Web Share + share target, Vibration, Wake Lock, WebAuthn platform authenticator (fingerprint), Contact Picker, notification actions, monochrome/themed icon, edge-to-edge insets, HDR, 120 Hz with power saving off. Build only on what the real phone reports. Correction to an earlier promise: on Android the icon badge likely comes from notification dots, not navigator.setAppBadge (verify on the phone).

### 2026-12-13T12:02:25Z
phase: backlog -> build

### 2026-12-13T12:11:02Z
Spike result: @serwist/vite writes sw.js outside dist/client (or loses it when limited to the client env); emitting a 2nd chunk in Start's client build fails ('multiple entries detected'). Decision (ADR docs/adr/0002-service-worker.md): serwist 9.6.0 runtime + own Vite plugin scripts/lib/service-worker.ts (nested IIFE build in generateBundle, precache list injected: hashed assets/ by URL, public files with content hash). skipWaiting/clientsClaim false. /sw.js gets its own CSP (SW_CSP, detach rule in _headers after /*). Registered in prod builds from __root.tsx. Checks: unit 6+1+1 new, entry.test _headers rule; e2e service-worker.spec 2 tests (both projects), e2e 59/59; mutation: detach removed -> both e2e fail; check:task exit 0. Next slice: manifest + icons (maskable, monochrome) + theme colors + CDP installability e2e.

### 2026-12-13T12:17:54Z
Part 2 (branch feat/dn-10-manifest, on top of PR #29): public/manifest.webmanifest (standalone, id/start_url/scope /, theme+background #0b1020), icons rendered from scripts/lib/icons.ts by node scripts/make-icons.ts (Playwright Chromium; any 192/512, maskable 192/512 at 0.8 scale, monochrome 512 at 0.7, inside the 80% safe zone), favicon generated from the same source, theme-color metas light #ffffff / dark #0b1020 (src/lib/brand.ts) as JSX in the root head (router dedupes meta by name). e2e/install.spec.ts: CDP Page.getInstallabilityErrors in full Chromium with an on-disk profile (headless shell always returns []; incognito adds in-incognito). Mutation: display browser -> fails with manifest-display-not-supported. e2e 65/65, check:task exit 0. PR #29 CI green (4/4). Placeholder colors and mark until DN-11/12.

### 2026-12-13T12:45:23Z
Review of PR #29 (request changes, 0 critical, 2 required) fixed. Split for PR size (991 > close to 1000): feat/dn-10-install 54287d5 = install-failure reporting (foundation/ui/service-worker.ts, kind serviceworker, e2e: icon 404 -> report), public precache allowlist + assets/ clash error + e2e every precached URL 200, requestRules /api/* network, envDir false, updateViaCache none, nits; PR now 826 lines. feat/dn-10-sw-kill = emergency worker src/sw-kill.ts (/sw-kill.js every build; DRIFTNET_SW_KILL=1 makes it /sw.js; no client reload, which would loop) + plugin tests + e2e (registrations 0, caches 0) + ADR 'Removing the worker' and 'Known limits'. Mutations: reporting disabled -> e2e fails; unregister removed -> e2e fails. check:task exit 0; e2e 63/63 (part 1), 65/65 (kill). DN-9 log: depends on DN-14 update prompt.

### 2026-12-13T12:55:39Z
Re-review: both branches approved. Optional items done: dotfiles never precached + ADR update-report gap (feat/dn-10-install f78929d); build warns on DRIFTNET_SW_KILL=1, live-check workerCheck (/sw.js own CSP, revalidated, has a precache list; checked against a real normal build: pass, kill build: fail), corrected no-reload reason (feat/dn-10-sw-kill af94caa). Manifest branch rebased (8bbb609): check:task exit 0, e2e 71/71. Not pushed yet.

### 2026-12-13T13:24:38Z
Manifest review: request changes (2 Required) -> fixed: icons.lock.json + pnpm icons (stale PNGs fail test/manifest.test.ts), pixel safe-zone e2e on served icons (maskable 0.40, monochrome 33/108), color-scheme light dark (dark mode no longer white). Optional: install.spec only in desktop project, INK = THEME_COLOR.dark, theme metas compared to THEME_COLOR. Mutations: stale drawing, maskable scale 1.1, monochrome 0.85 all fail. Brave likely shortcut not WebAPK: record on phone; ADR updated. #29 merged (c3121fb), #30 rebased onto main.

### 2026-12-13T13:53:23Z
PR #31 re-review: approved. Optional fixes: monochrome must be fully opaque (maxAlpha 255; 80% opacity mutation fails), base.css colors unit-checked against THEME_COLOR, drawingHash covers the whole screenshot page (iconPage), ADR: what installing from Chrome means (Chrome profile, push via Chrome, no Shields). Left: scripts/lib/service-worker.ts keeps its own createHash (16-hex revisions; importing the icon module there would couple unrelated code).
