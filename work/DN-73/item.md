---
id: DN-73
title: "L11: A lead's page: who, where found, what happened"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
`lead.get`, `lead.sightings`, `lead.timeline` and the route `/leads/$leadId`, which a notification may open too. Reading only.

## Acceptance criteria
- [ ] Matches the prototype in every state; an old id of a joined lead opens the one that stayed, a deleted one says it is gone
- [ ] Strangers' text shows as text: a sighting full of tags, scripts and hidden characters changes nothing on the page; links are `http(s)` with `noopener noreferrer`
- [ ] Back returns to the same place and view in the list, with the focus on that lead; axe clean in both themes (`/leads/$leadId` in `e2e/screens.ts`); under 160 kB
- [ ] Instrumentation: each of the three procedures logs `foundation.rpc.completed` or `.failed` with its name and time and nothing of the lead; a page that didn't load is reported as `client.error.reported` and shown (asserted with `expectLogged`)

## Verification
- [ ] pnpm test:browser leads
- [ ] pnpm test:e2e leads slide
- [ ] pnpm test:e2e a11y
- [ ] pnpm check:task

## Dependencies
DN-67, DN-69, DN-72

## Files likely touched
- `src/routes/_app/leads_.$leadId.tsx`
- `src/modules/leads/ui/lead/*`
- `src/modules/leads/api/router.ts`
- `src/modules/foundation/push/places.ts`
- `e2e/lead.spec.ts`
