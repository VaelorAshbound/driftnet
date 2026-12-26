---
id: DN-85
title: A test of the quiet hours fails for one minute a day
phase: done
priority: medium
origin: DN-69
created: 2026-12-26T00:09:57Z
updated: 2026-12-26T04:29:29Z
---

## Description
`src/modules/foundation/push/devices.test.ts`, "says when it is quiet, and until when", asks the real
clock. Its quiet hours are 23:59 to 23:58 UTC, so in the one minute between them nothing is quiet and
the test fails. Seen on 2026-12-25 at 23:58 UTC in a `check:task` that had nothing to do with it.

## Acceptance criteria
- [x] The test sets the time itself, and passes at 23:58 UTC too
- [x] No other unit test asks the real clock for a time of day

## Verification
- [x] vp test run src/modules/foundation/push

## Dependencies
None

## Files likely touched
- `src/modules/foundation/push/devices.test.ts`
