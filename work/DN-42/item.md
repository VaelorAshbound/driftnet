---
id: DN-42
title: A new app icon in the app's look
phase: backlog
priority: medium
origin: DN-14
created: 2026-12-23T10:18:06Z
updated: 2026-12-23T10:18:06Z
---

The owner on the phone, 2026-12-23: "We can do better." The wave on navy is DN-10's placeholder, from
before the design system.

## Acceptance criteria
- [x] Three or four really different drawings in the app's glass look, shown to the owner in one
      picture at real size: on a home screen by day and at night, as a themed (monochrome) icon, in a
      notification and as a browser tab's favicon at 16 px. The owner picks.
- [x] The chosen one in every size and purpose (`scripts/lib/icons.ts`, `pnpm icons`): any, maskable
      (80% circle), monochrome (66/108 zone), favicon; the lock file and `test/manifest.test.ts` pass.
- [x] Contrast of the shape on its ground at least 3:1, by day and at night.
- [x] The splash screen fits (the manifest's background_color).
- [ ] The owner sees it on the phone (Android can take a day to swap an installed icon; reinstalling
      does it at once).
