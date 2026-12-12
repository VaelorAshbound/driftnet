---
id: DN-15
title: "F12: Shared contracts C0: oRPC at /api, error codes, ids, pages"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Mount oRPC (v2) under Hono at /api/rpc with errorStatusMap built from the C0 table, branded UUIDv7 ids with newId(), Page<T> + opaque cursors, and the shared error body for plain Hono routes. Module-boundary enforcement lives in dependency-cruiser (set up in F1b), not in a test written here.

## Acceptance criteria
- [ ] Handler test: every C0 code maps to its status; unmapped codes fail the test
- [ ] Cursor round-trip test, including a tampered cursor → VALIDATION_FAILED
- [ ] Instrumentation: every oRPC error logs `rpc.error` with code, procedure path and `requestId`; `INTERNAL` logs the redacted cause; successful calls log `rpc.call` with path and durationMs

## Verification
- [ ] vp test run

## Dependencies
DN-4, DN-20

## Files likely touched
- `src/modules/foundation/contract.ts`
- `src/modules/foundation/api/rpc.ts`
- `src/lib/ids.ts`
- `src/lib/page.ts`
- `test/boundaries.test.ts`
