---
id: DN-85
title: A test of the quiet hours fails for one minute a day
phase: backlog
priority: medium
origin: DN-69
created: 2026-12-26T00:09:57Z
updated: 2026-12-26T00:09:57Z
---

## Description
`src/modules/foundation/push/devices.test.ts`, "says when it is quiet, and until when", asks the real
clock. Its quiet hours are 23:59 to 23:58 UTC, so in the one minute between them nothing is quiet and
the test fails. Seen on 2026-12-25 at 23:58 UTC in a `check:task` that had nothing to do with it.

## Acceptance criteria
- [ ] The test sets the time itself, and passes at 23:58 UTC too
- [ ] No other unit test asks the real clock for a time of day

## Verification
- [ ] vp test run src/modules/foundation/push

## Dependencies
None

## Files likely touched
- `src/modules/foundation/push/devices.test.ts`
