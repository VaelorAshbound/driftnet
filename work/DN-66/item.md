---
id: DN-66
title: "L4: A source hands over what it found"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
Tables `leads`, `lead_keys` and `lead_sightings` (with the lead each key and sighting came with, so that leads can be taken apart later), `recordSightings`, `readLead` and `readSightings`. `Source` and `LeadsAccess` are put together in `src/server`.

## Acceptance criteria
- [ ] 20 calls at once with one business make one lead with 20 sightings; the same batch twice changes no count; an older `seenAt` changes nothing; a later sighting leaves what the lead has (DB tests, as the app role)
- [ ] A made-up source, written only against `#/modules/leads`, fills the store; a refused or failing item leaves the others saved; a dismissed lead answers `DISMISSED` and isn't seen again
- [ ] All three tables are in `PERSONAL_DATA`; Instrumentation: `leads.sightings.recorded` with source and counts, and a marked lead's name, site and text in no log line (asserted with `expectLogged`)

## Verification
- [ ] vp test run src/modules/leads
- [ ] pnpm db:migrate && pnpm test:db
- [ ] pnpm check:task

## Dependencies
DN-63, DN-83

## Files likely touched
- `src/modules/leads/schema.ts`
- `src/modules/leads/record/*.ts`
- `src/modules/leads/index.ts`
- `db/migrations/*_leads.sql`
- `test/db/leads.test.ts`
