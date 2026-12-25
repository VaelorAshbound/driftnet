---
id: DN-70
title: "L8: Save and Dismiss, with Undo"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
`lead.setStatus` and the two buttons on a row. The row leaves its view at once, Undo brings it back, the focus goes to a sensible place, and a no from the server puts it back with the reason.

## Acceptance criteria
- [ ] Save, Dismiss and Undo work by thumb, keyboard and screen reader; the counts follow
- [ ] Changed on another device: the screen reads again and says what is true now; a tap whose answer got lost ends as "saved", not as an error (e2e, two devices)
- [ ] Offline the buttons are off and say why; Instrumentation: `leads.lead.moved` with `by: owner` (asserted)

## Verification
- [ ] pnpm test:browser leads
- [ ] pnpm test:e2e leads
- [ ] pnpm check:task

## Dependencies
DN-67, DN-69

## Files likely touched
- `src/modules/leads/api/router.ts`
- `src/modules/leads/ui/list/*`
- `e2e/leads.spec.ts`
