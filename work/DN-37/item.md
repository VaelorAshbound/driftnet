---
id: DN-37
title: e2e/push.spec.ts:113 (a push that can't be read) sometimes fails
phase: backlog
priority: low
origin: DN-13
created: 2026-12-22T12:25:47Z
updated: 2026-12-22T12:25:47Z
---

The e2e test "a push that can't be read still shows a notification" failed now and then
during DN-13 and passed on the next run with no change. Find out why (a wait that is too
short, or two pushes at once in the service worker) and fix the cause. No retry, no skip.
