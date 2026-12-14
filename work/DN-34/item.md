---
id: DN-34
title: Safe areas and phone-check follow-ups
phase: backlog
priority: medium
origin: DN-32
created: 2026-12-14T07:57:51Z
updated: 2026-12-14T07:57:51Z
---

Follow-ups from the DN-9 and DN-32 phone checks (2026-12-14). Module: foundation · Size: S

## Acceptance criteria
- [x] Page content keeps clear of the phone's safe areas (`env(safe-area-inset-*)`), so text never sits under the status bar or camera when Chrome's short-edges flag is on; layout unchanged when the insets are 0. e2e with emulated insets.
- [x] `/dev/device` no longer says "Dev only."
- [x] A failed service-worker registration report keeps Chrome's reason (the text after the URLs), e.g. "The user denied permission to use Service Worker". Server redaction unchanged.
- [x] `docs/device-xiaomi-17-ultra.md`: installed-app readings with and without the flag, 60 Hz explanation corrected (not power saving), the phone settings Driftnet needs (JavaScript, site data exception, short-edges flag). ADR 0002 notes the flag.
- [x] CONSTRAINTS W1 row removed (DN-9 closed).
- [x] DN-9 and DN-32 wi logs committed.

## Verification
- [x] `pnpm check:task`; the safe-area e2e fails with any side's inset removed
