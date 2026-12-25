---
id: DN-74
title: "L12: Notes"
phase: backlog
priority: medium
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
Table `lead_notes` (with the lead each note came with), `note.save` and `note.remove`; write, change and remove on the lead's page, and the note in Add.

## Acceptance criteria
- [ ] A note sent twice is one note; changed on two devices gives the choice Settings gives; removed can be undone within a day
- [ ] A 101st note and one over 5,000 characters are refused in plain words; what was typed is never lost by an error
- [ ] The column is in `PERSONAL_DATA`; Instrumentation: `leads.note.saved` and `.removed` with ids only, and no log line holds a note (asserted with a marked one)

## Verification
- [ ] pnpm test:db
- [ ] pnpm test:browser leads
- [ ] pnpm test:e2e lead

## Dependencies
DN-71, DN-73

## Files likely touched
- `src/modules/leads/schema.ts`
- `src/modules/leads/api/notes.ts`
- `src/modules/leads/ui/lead/notes*`
- `db/migrations/*_lead_notes.sql`
- `e2e/lead.spec.ts`
