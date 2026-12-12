---
id: DN-16
title: "F13: Idempotency keys table and claim helper"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: S

## Description
idempotency_keys (scope, key unique, payload_hash, state, result, created_at), claim() with INSERT-based winner selection, replay, IDEMPOTENCY_KEY_REUSED on a different payload, CONFLICT while in flight, 30-day retention via a daily cleanup later in F17.

## Acceptance criteria
- [ ] DB test: 10 concurrent claims of one key → exactly one winner
- [ ] Same key + different payload → IDEMPOTENCY_KEY_REUSED; replay returns the stored result
- [ ] Instrumentation: `idempotency.replayed`, `idempotency.key_reused` and `idempotency.conflict` events with scope (never the payload) (asserted with `expectLogged`)

## Verification
- [ ] pnpm test:db -- idempotency

## Dependencies
DN-15, DN-5

## Files likely touched
- `src/modules/foundation/idempotency.ts`
- `db/schema/foundation.ts`
- `migration`
- `test/db/idempotency.test.ts`
