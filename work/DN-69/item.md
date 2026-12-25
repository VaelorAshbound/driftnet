---
id: DN-69
title: "L7: The Leads list"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
`lead.list` and `lead.overview`, and the Leads tab as chosen: views with counts, search, source filter, older ones on demand. Loaded after the frame, like Jobs. The view and the filter are in the address (Zod, `.catch()`); the words of a search are kept in the history entry instead, never in a URL.

## Acceptance criteria
- [ ] Matches the prototype on the xiaomi-17-ultra profile and on a wide screen, in every state; with an empty store the shell's own tests pass unchanged
- [ ] Two pages never lose or repeat a lead while new ones arrive; a hand-edited address falls back safely; both procedures are `ownerOnly` (`test/access.test.ts`)
- [ ] axe has no violation and nothing incomplete in both themes; `/leads` stays under 160 kB and joins the pages Lighthouse measures (95 / 100 / 100); a search is in no URL and no log line; Instrumentation: a failed load is reported as a client error and shown (asserted)

## Verification
- [ ] pnpm test:browser leads
- [ ] pnpm test:e2e leads shell swipe columns
- [ ] pnpm test:e2e a11y, pnpm lighthouse
- [ ] pnpm check:task

## Dependencies
DN-64, DN-65, DN-66

## Files likely touched
- `src/modules/leads/contract.ts`
- `src/modules/leads/api/router.ts`
- `src/modules/leads/ui/list/*`
- `src/routes/_app/leads.tsx`
- `e2e/leads.spec.ts`
