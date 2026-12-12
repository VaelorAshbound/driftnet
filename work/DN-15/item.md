---
id: DN-15
title: "F12: Shared contracts C0: oRPC at /api, error codes, ids, pages, boundary test"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Mount oRPC (v2) under Hono at /api/rpc with errorStatusMap built from the C0 table, branded UUIDv7 ids with newId(), Page<T> + opaque cursors, the shared error body for plain Hono routes, and the module-boundary test (internal imports, wrong-direction imports per CAPABILITY-MAP.md).

## Acceptance criteria
- [ ] Handler test: every C0 code maps to its status; unmapped codes fail the test
- [ ] Boundary test fails on each planted violation and passes on the clean tree
- [ ] Cursor round-trip test, including a tampered cursor → VALIDATION_FAILED

## Verification
- [ ] vp test run

## Dependencies
DN-4

## Files likely touched
- `src/modules/foundation/contract.ts`
- `src/modules/foundation/api/rpc.ts`
- `src/lib/ids.ts`
- `src/lib/page.ts`
- `test/boundaries.test.ts`
