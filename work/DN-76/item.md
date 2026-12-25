---
id: DN-76
title: "L14: The question \"Is this the same?\""
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
Hints that meet another lead's key become a question on both leads; table `lead_not_same` remembers a no. `same.refuse`, and the question on the lead's page and as a mark in the list.

## Acceptance criteria
- [ ] The uncertain pairs of L1 each make their question, on both leads, with the right reason; two websites with one name make none
- [ ] "Not the same" is never asked again, also after new sightings; at most five questions for a lead
- [ ] 20,000 leads with common names: opening a lead asks the database for its questions through the index (`explain`); Instrumentation: `leads.question.asked` with the reason, when a sighting or a change makes one and not when a page shows it, and `.refused` (asserted)

## Verification
- [ ] vp test run src/modules/leads
- [ ] pnpm test:db
- [ ] pnpm test:browser leads

## Dependencies
DN-73

## Files likely touched
- `src/modules/leads/join/questions.ts`
- `src/modules/leads/schema.ts`
- `db/migrations/*_lead_not_same.sql`
- `src/modules/leads/ui/lead/questions*`
- `test/db/leads-same.test.ts`
