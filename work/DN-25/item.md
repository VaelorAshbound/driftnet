---
id: DN-25
title: "F22: Costs screen: month spend vs budget"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: S

## Description
spend.summary and spend.setCap procedures and the Costs screen from the prototype: cap, spent, reserved, by service and by task, against the $50-100 budget, with designed empty and error states.

## Acceptance criteria
- [ ] Screen matches the prototype on the xiaomi-17-ultra profile
- [ ] setCap with a stale version → CONFLICT message in the UI
- [ ] axe clean in both themes
- [ ] Instrumentation: a failed Costs load is reported through the client-error path and shown as the designed error state (browser test) (asserted with `expectLogged`)

## Verification
- [ ] pnpm test:e2e costs

## Dependencies
DN-24, DN-14

## Files likely touched
- `src/modules/foundation/api/spend.ts`
- `src/routes/_app/more/costs.tsx`
- `e2e/costs.spec.ts`
