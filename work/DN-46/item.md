---
id: DN-46
title: A Refresh button for tap and click
phase: build
priority: medium
parent: DN-3
origin: DN-14
created: 2026-12-23T16:13:07Z
updated: 2026-12-23T16:19:34Z
---

From the accessibility audit at DN-14 T9 (WCAG 2.5.7 and 2.5.1): Refresh works by pulling down, or by
its button once a keyboard's focus is on it. By a single tap or a click there is no way. The spec asks
for gestures "with button equivalents" (DN-14, description).

Proposed: one visible Refresh on More, and in the menu from 1024 px. Same action, same messages
(`src/modules/foundation/ui/update.ts`, `refresh`). The owner's yes: "Go", 2026-12-23.

## Acceptance criteria
- [x] One tap on a phone and one click on a laptop refresh the screen, and say how it went.
- [x] A second failed Refresh is said, and seen (DN-44, the same function).
- [x] No route goes over 160 kB of JavaScript; axe passes in both themes.
