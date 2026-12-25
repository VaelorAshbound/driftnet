---
id: DN-77
title: "L15: Join two leads, and take them apart"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
`same.join` and `same.takeApart`, without a screen: what moves, which status counts, what goes back, and old ids that keep working. Table `lead_joins`: when, and what the lead that stayed had before; `leads.taken_apart_at`.

## Acceptance criteria
- [ ] Join, then take apart: both leads are as before, field by field but for `version`; notes go back too, and a dismissed lead is dismissed again; no question returns; a sighting of the joined one in between, and a `contactedAt` that only one of them has from a module, come out right; what was added after the join stays with the one that stayed (DB test)
- [ ] A+B and B+A at once, a join while a source records, and three joined in a row: one lead, nothing lost, no deadlock (DB test)
- [ ] Every function of L1 and procedure of L2 takes the old id; `src/modules/leads/join/**` is on Stryker's critical list; Instrumentation: `leads.lead.joined` and `.taken-apart` (asserted)

## Verification
- [ ] pnpm test:db
- [ ] vp test run src/modules/leads/join
- [ ] pnpm check:task

## Dependencies
DN-74, DN-76

## Files likely touched
- `src/modules/leads/join/join.ts`
- `src/modules/leads/join/take-apart.ts`
- `src/modules/leads/api/router.ts`, `schema.ts`, `db/migrations/*_lead_joins.sql`
- `test/db/leads-join.test.ts`
