---
id: DN-71
title: "L9: Add a lead by hand"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
`lead.add` and the sheet: website or name, and a note's place that L12 fills. Known, or dismissed once, is said with a link to the lead.

## Acceptance criteria
- [ ] The same website twice is one lead, and the second time says so; the same name twice is two leads
- [ ] Sent twice, one after the other and at once, it adds once (`claim()` in the same transaction, DB test); other content with that `entryId` is refused
- [ ] What was typed survives an error and a lost connection; Instrumentation: `leads.lead.added` (asserted)

## Verification
- [ ] pnpm test:db
- [ ] pnpm test:browser leads
- [ ] pnpm test:e2e leads

## Dependencies
DN-67, DN-69

## Files likely touched
- `src/modules/leads/record/add.ts`
- `src/modules/leads/api/router.ts`
- `src/modules/leads/ui/add/*`
- `e2e/leads.spec.ts`
