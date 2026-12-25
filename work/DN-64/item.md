---
id: DN-64
title: "L2: Foundation's page helpers, for every module's screens"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: S

## Description
Screens of another module need the API call, kept answers, the connection, page watch and the small pieces around them. Today they are foundation's own, and know only its procedures. Opens them the way the owner chose (plan, "Your answer"), with ADR 0015. Nothing a user sees changes.

## Acceptance criteria
- [ ] A made-up second module's screen code uses the helpers and calls its own procedures, typed by its own contract
- [ ] Kept answers work for a module's own list of procedures: a write of one module drops only that module's; foundation's tests pass without a changed assertion
- [ ] No route grows by more than 0.5 kB; ADR 0015 written, and the third door named in `CONSTRAINTS.md` (owner's label), `AGENTS.md` and SPEC-foundation C0; a planted import of any other foundation file from another module still fails `check:boundaries`
- [ ] Instrumentation: a call of another module logs `foundation.rpc.completed` or `.failed` with its own procedure name and the request id, and a crash of its screen is reported as `client.error.reported` (asserted with `expectLogged`)

## Verification
- [ ] pnpm check:task
- [ ] pnpm test:e2e (offline, jobs, settings specs)
- [ ] vp build && pnpm exec size-limit

## Dependencies
None

## Files likely touched
- `src/modules/foundation/client.ts`
- `src/modules/foundation/ui/rpc-call.ts`
- `src/modules/foundation/ui/kept.ts`
- `.dependency-cruiser.cjs`
- `docs/adr/0015-*.md`
