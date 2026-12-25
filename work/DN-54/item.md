---
id: DN-54
title: One way out, one small store, one 'didn't load' for all screens
phase: backlog
priority: medium
origin: DN-26
created: 2026-12-25T05:32:07Z
updated: 2026-12-25T05:32:07Z
---

The simplify pass over the screens of DN-19, DN-21, DN-22 and DN-23 to DN-26. The same three
pieces were written out in seven or eight places each.

- [x] `leaveSignedOut()` in `ui/page-watch.ts`: to the sign-in page, and back here after it
- [x] `listeners()` in `ui/listeners.ts`: who wants to know when a store changes
- [x] `DidNotLoad` in `ui/did-not-load.tsx`: what a screen says when its data didn't come
- [x] No existing test changed
