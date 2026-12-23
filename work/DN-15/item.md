---
id: DN-15
title: "F12: Shared contracts C0: oRPC at /api, error codes, ids, pages"
phase: review
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-23T17:11:22Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Mount oRPC 1.17 under Hono at /api/rpc with one error map built from the C0 table, branded UUIDv7 ids with newId(), Page<T> + opaque cursors, and the shared error body for plain Hono routes. Module-boundary enforcement lives in dependency-cruiser (set up in F1b), not in a test written here.

## Acceptance criteria
- [x] Handler test: every C0 code maps to its status; unmapped codes fail the test
- [x] Cursor round-trip test, including a tampered cursor → VALIDATION_FAILED
- [x] Instrumentation: every oRPC error logs `foundation.rpc.failed` with code, procedure path and `requestId`; `INTERNAL` logs the redacted cause; successful calls log `foundation.rpc.completed` with path and durationMs

## Verification
- [x] vp test run

## Dependencies
DN-4, DN-20

## Files likely touched
- `src/modules/foundation/contract.ts`
- `src/modules/foundation/api/rpc.ts`
- `src/lib/ids.ts`
- `src/lib/page.ts`
- `test/boundaries.test.ts`
