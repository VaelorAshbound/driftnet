---
id: DN-67
title: "L5: Status, and the timeline"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
Table `lead_events`; `moveLead` and `addLeadEvent` for other modules; the rule of who may move what, in one table in code that the owner's own changes will use too.

## Acceptance criteria
- [ ] Every pair of statuses is tested for a module and for the owner; what a module may not do changes nothing; `contactedAt` follows the spec's rule, and a module's move that changes nothing still makes it permanent
- [ ] A dismissal and a `moveLead` at the same moment: never contacted after dismissed (DB test); an event sent twice is one line, with other words `IDEMPOTENCY_KEY_REUSED`; the title and detail of an event are in `PERSONAL_DATA`
- [ ] `src/modules/leads/status/**` is on Stryker's critical list; Instrumentation: `leads.lead.moved` with from, to and by, and `leads.move.refused` (warn) with by and the reason (asserted with `expectLogged`)

## Verification
- [ ] vp test run src/modules/leads/status
- [ ] pnpm test:db
- [ ] pnpm check:task

## Dependencies
DN-66

## Files likely touched
- `src/modules/leads/status/*.ts`
- `src/modules/leads/schema.ts`
- `src/modules/leads/index.ts`
- `db/migrations/*_lead_events.sql`
- `test/db/leads-status.test.ts`
