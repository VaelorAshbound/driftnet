---
id: DN-26
title: "F23: Offline: cached screens, offline banner, writes need a connection"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Service worker caching per the F7 ADR: app shell precached, last-loaded screen data readable offline (TanStack Query persistence or SW cache as decided), offline banner, writes disabled with 'needs a connection' (aria-disabled, not disabled), onlineManager wired.

## Acceptance criteria
- [ ] E2E: visit Today and Settings, go offline after hydration, reload → cached data + banner
- [ ] A save while offline shows 'needs a connection' and changes nothing
- [ ] Instrumentation: service-worker install/activate failures and offline fallbacks reported as `sw.*` events through the client-error path (asserted with `expectLogged`)

## Verification
- [ ] pnpm test:e2e offline
- [ ] owner airplane-mode check on the phone

## Dependencies
DN-10, DN-14, DN-22

## Files likely touched
- `src/sw.ts`
- `src/lib/query-persist.ts`
- `src/components/shell/offline-banner.tsx`
- `e2e/offline.spec.ts`
