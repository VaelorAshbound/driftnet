---
id: DN-78
title: "L16: The screen for the same or not"
phase: backlog
priority: medium
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
Both leads side by side, what matches marked; Same or Not the same; and on the lead's page what was joined, with Take apart.

## Acceptance criteria
- [ ] Matches the prototype in every state, also when one of the two was deleted or joined on another device meanwhile
- [ ] After Same the lead that stayed is open and says what was joined; Take apart is one tap away there
- [ ] Works by thumb, keyboard and screen reader; axe clean in both themes
- [ ] Instrumentation: Same, Not the same and Take apart each log their event once, with the request id (`leads.lead.joined`, `leads.question.refused`, `leads.lead.taken-apart`); a load that fails is reported as `client.error.reported` (asserted)

## Verification
- [ ] pnpm test:browser leads
- [ ] pnpm test:e2e lead

## Dependencies
DN-72, DN-77

## Files likely touched
- `src/modules/leads/ui/same/*`
- `src/modules/leads/ui/lead/joined*`
- `e2e/lead-same.spec.ts`
