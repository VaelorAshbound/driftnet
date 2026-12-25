---
id: DN-57
title: A tap right after a flick can lose to the flick
phase: review
priority: medium
created: 2026-12-25T08:23:12Z
updated: 2026-12-25T10:12:16Z
---

Seen once in CI (#194, e2e 3, `swipe.spec.ts` "a tap right after a flick is heard, scrolled down"):
the address was /deals, and after five seconds Approve was on the screen. The flick's own change of
tab may come after the tap's.

- [x] Made to happen on purpose (many times, with the CPU held back)
- [x] The tap wins, whatever the order
