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
- [x] 150-154 of the 160 kB of JavaScript per route are used (T9, 2026-12-23). **Before TanStack
  Query (DN-15) comes in: bake the class tables in.** `cn` with our theme set up while running
  (`cn/config`, `src/lib/utils.ts`) is 16.4 kB gzip; with `cn build` it is 8.9 kB (measured: 72 kB
  of code become 20). How: `cn/vite` in `vite.config.ts` with `content: ["src/**/*.{ts,tsx}"]`, and
  `createCn(tables)` from `cn/engine`; it reads `--text-*` and `--ease-*` from `app.css` itself.
  The tables are a generated file: unit tests and `tsc` run without the plugin, so it must exist
  before them. `utils.test.ts` stays as it is and must pass. The rest of the entry file: React
  63.5 kB, the router 27, seroval 10, the shell 8, icons 5.
- After the deploy: check content-encoding on HTML, JS and CSS, HTTP/3, and that no
  `Vary: Origin` comes with the assets.
