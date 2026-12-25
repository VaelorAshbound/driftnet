---
id: DN-33
title: "Emergency build check: DRIFTNET_SW_KILL reaches the built Worker"
phase: backlog
priority: medium
origin: DN-32
created: 2026-12-14T06:37:32Z
updated: 2026-12-14T06:37:32Z
---

From the DN-32 review (finding 3). The chain `DRIFTNET_SW_KILL=1` → vite `define` → `__DRIFTNET_SW_KILL__` → `handleRequest(..., { emergency })` is only unit-tested at `handleRequest`; the built Worker was checked once by hand.

## Acceptance
- [x] A repo script (e.g. `scripts/emergency-check.ts`) builds with `DRIFTNET_SW_KILL=1` (and then, in its place, a normal build) and checks: `/` sends `Clear-Site-Data: "cache", "storage"`, `/api/health` doesn't, `/sw.js` is the kill worker; and a normal build sends no `Clear-Site-Data` anywhere.
- [x] It fails if the define or the `emergency` option is dropped (mutation shown).
- [x] ADR 0002 "Removing the worker" step 1 says to run it before any emergency deploy.

## Verification
- `pnpm check:task`; the script on both builds; the mutants.
