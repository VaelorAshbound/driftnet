---
id: DN-68
title: "L6: What changed: how later modules hear of leads"
phase: backlog
priority: medium
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: S

## Description
`readLeadChanges`: new and changed leads after a cursor, oldest change first, without the last minute.

## Acceptance criteria
- [ ] A made-up later module, written only against `#/modules/leads`, finds every lead: also one saved long after it was found, and one whose transaction was slow; one that takes over 30 seconds is stopped (DB test)
- [ ] Seen again without a change doesn't bring a lead back; the cursor stays good when nothing came
- [ ] The query reads its index with no sort (`explain`); Instrumentation: `leads.changes.read` with how many and how far behind (asserted with `expectLogged`)

## Verification
- [ ] vp test run src/modules/leads/record
- [ ] pnpm test:db

## Dependencies
DN-67

## Files likely touched
- `src/modules/leads/record/changes.ts`
- `src/modules/leads/index.ts`
- `test/db/leads-changes.test.ts`
