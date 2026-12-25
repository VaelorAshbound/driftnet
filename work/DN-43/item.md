---
id: DN-43
title: Don't store the icons only the phone's system reads
phase: backlog
priority: low
origin: DN-42
created: 2026-12-23T11:07:13Z
updated: 2026-12-23T11:07:13Z
---

The service worker stores every file in `public/icons/`, and downloads all of them again at each
update. Since DN-42 that is 460 kB instead of 46. The app itself uses three: the favicon, `icon-192`
and `monochrome-512` (both in notifications). The phone's system reads the others at install, without
the worker. Lossless squeezing saves only 15%.

## Acceptance criteria
- [x] The precache list has only the icons the app or its worker asks for (`isPrecached`,
      `scripts/lib/service-worker.ts`); about 410 kB less at every update.
- [x] The test that lists the stored files changes with it: the owner approves that (floor guard).
- [x] Installing and notifications work as before (`e2e/install.spec.ts`, `e2e/push.spec.ts`).
