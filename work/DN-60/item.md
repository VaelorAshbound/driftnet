---
id: DN-60
title: "The worker gives way at once: saving pages doesn't hold up a new version"
phase: done
priority: high
parent: DN-3
origin: DN-43
created: 2026-12-25T15:37:29Z
updated: 2026-12-25T15:38:50Z
---

Right after the app opens, its worker saves the app's pages for reading offline, one after the other. A new version of the worker can't take over until that is done: also not the emergency one, and not after a tap on Update. With one second per page the emergency worker took 18 seconds. Seen as a red `e2e/service-worker.spec.ts` in CI (2026-12-25), twice.

## Acceptance criteria
- [x] A worker that is about to be replaced stops saving after the page it is at
- [x] With slow pages the emergency worker is done in seconds, in a browser
- [x] The emergency worker's test passes 20 times in a row
