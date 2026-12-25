---
id: DN-82
title: "L20: Acceptance: the 13 criteria, live, on the phone"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
50,000 made-up leads for the two speed criteria, the evidence for all 13 in `docs/verification/`, `/agent-skills:ship`, the deploy with the owner's yes, and the owner's check on the phone.

## Acceptance criteria
- [ ] Each of the spec's 13 criteria has its evidence, by test name or measurement; the list uses its index and a search takes under 200 ms at 50,000 (DB test)
- [ ] Live: migrations run and `LEAD_HASH_KEY` set with the owner's yes, `live-check`, `a11y:live` and `lighthouse:live` pass, each named event seen in Workers Observability with its request or run id, and one failure made on purpose found there without reading the code
- [ ] The owner accepts the screens on the Xiaomi 17 Ultra; made-up leads are gone from production

## Verification
- [ ] pnpm check:full in CI
- [ ] pnpm live-check
- [ ] The owner's yes in `wi log`

## Dependencies
DN-68, DN-70, DN-75, DN-78, DN-80, DN-81

## Files likely touched
- `test/db/leads-scale.test.ts`
- `docs/verification/leads.md`
- `docs/runbooks/*`
