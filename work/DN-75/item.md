---
id: DN-75
title: "L13: Change a lead: name, website, status"
phase: backlog
priority: medium
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: S

## Description
`lead.update` and the status menu on the lead's page. Another website makes another identity.

## Acceptance criteria
- [ ] A website that another lead has answers `website-taken` and offers that lead; the form keeps what was typed
- [ ] After a new website, a source that finds that site finds this lead (test with `recordSightings`)
- [ ] The owner can set every status; back to new or saved clears `contactedAt` only when the owner had set it; Instrumentation: `leads.lead.updated` with the names of the changed fields, never their values (asserted)

## Verification
- [ ] vp test run src/modules/leads
- [ ] pnpm test:e2e lead

## Dependencies
DN-73

## Files likely touched
- `src/modules/leads/api/router.ts`
- `src/modules/leads/record/update.ts`
- `src/modules/leads/ui/lead/edit*`
- `e2e/lead.spec.ts`
