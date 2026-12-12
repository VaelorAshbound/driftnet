---
id: DN-24
title: "F21: AI and spend control (C4): tasks, reserve-then-settle, ledger, caps"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
defineAiTask/runAi on AI SDK + OpenRouter (check current AI SDK docs), \p{Cf} cleaning and input cut, reservation under advisory lock, settle from step usage (also on schema failure), unknown outcome kept as spent, nightly reconcile job, recordSpend for other services, caps read field by field with $0 fallback.

## Acceptance criteria
- [ ] DB test: 20 parallel runAi calls against $0.01 remaining → none passes the cap
- [ ] Invalid-output call still records its real cost
- [ ] Cap row unreadable → treated as $0, never a default
- [ ] Instrumentation: `ai.call` with task, model, input/output tokens, costCents, outcome; `spend.cap_reached`; `spend.reconciled` with the difference (asserted with `expectLogged`)

## Verification
- [ ] pnpm test:db spend

## Dependencies
DN-16, DN-21, DN-22

## Files likely touched
- `src/modules/foundation/ai/*.ts`
- `src/modules/foundation/spend/*.ts`
- `test/db/spend.test.ts`
