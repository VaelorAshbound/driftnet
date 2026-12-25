---
id: DN-79
title: "L17: Delete a lead for good"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
Table `lead_tombstones`, the keyed hash with `LEAD_HASH_KEY`, `lead.erase` with its question, and the refusal in `recordSightings` and `lead.add`. The test that every `lead_id` in the database cascades.

## Acceptance criteria
- [ ] After deleting, no table has a row of the lead or of those joined into it, and the tombstone holds nothing readable; on request, neither a source nor the form brings it back
- [ ] Without `LEAD_HASH_KEY` recording and deleting throw and log `leads.hash-key.missing` (error), and `docs/runbooks/lead-hash-key.md` says what to do; a planted table with a `lead_id` and no cascade fails the test
- [ ] The question says what goes and can't be undone; `src/modules/leads/forget/**` is on Stryker's critical list; Instrumentation: `leads.lead.erased` with the reason (asserted)

## Verification
- [ ] pnpm test:db
- [ ] vp test run src/modules/leads/forget
- [ ] pnpm test:e2e lead

## Dependencies
DN-77

## Files likely touched
- `src/modules/leads/forget/erase.ts`
- `src/modules/leads/forget/hash.ts`
- `src/modules/leads/schema.ts`
- `db/migrations/*_lead_tombstones.sql`
- `env.ts`
