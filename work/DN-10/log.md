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
