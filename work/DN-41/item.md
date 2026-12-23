---
id: DN-41
title: "Speed audit leftovers: unused icons, 0-RTT, JavaScript room"
phase: backlog
priority: low
origin: DN-14
created: 2026-12-23T09:47:51Z
updated: 2026-12-23T09:47:51Z
---

From the speed audit before the shell's first deploy (all Low; the shell is fast enough):

- The service worker precaches three icons the app never shows (icon-512, maskable-192,
  maskable-512): 28.6 of the install's 170 kB (`scripts/lib/service-worker.ts`, `isPrecached`).
- 0-RTT in the Cloudflare zone (off by default) saves about one round trip per cold open on mobile
  data (reasoned). Such requests can be replayed: fine only while a GET changes nothing. Owner's
  choice, a dashboard setting.
- 146-150 of the 160 kB of JavaScript per route are used. Measure TanStack Query (DN-15) before
  adding it; tailwind-merge in the entry file is about 10.5 kB.
- After the deploy: check content-encoding on HTML, JS and CSS, HTTP/3, and that no
  `Vary: Origin` comes with the assets.
