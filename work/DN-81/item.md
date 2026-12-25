---
id: DN-81
title: "L19: Leads without a connection"
phase: backlog
priority: medium
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: S

## Description
The five read procedures join what the device keeps; every write of the module drops them.

## Acceptance criteria
- [ ] In airplane mode the list and a lead that was opened can be read, with how old it is; each writing button says that it needs a connection
- [ ] After Dismiss, Delete or Join, the old answer never shows again, also when the answer to the write got lost
- [ ] Signing out leaves no lead on the device (e2e looks into the caches)
- [ ] Instrumentation: opening Leads offline, and an answer the device couldn't keep, are reported as `client.error.reported` (kind `serviceworker`) once there is a connection, with nothing of a lead (asserted)

## Verification
- [ ] pnpm test:e2e offline leads
- [ ] vp test run src/modules/leads/ui

## Dependencies
DN-64, DN-74, DN-78, DN-79

## Files likely touched
- `src/modules/leads/ui/kept.ts`
- `e2e/leads-offline.spec.ts`
