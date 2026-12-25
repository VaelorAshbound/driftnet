---
id: DN-63
title: "L1: Who is who: what a sighting is recognised by"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
The pure half of the spec's "Who is who", with no database: `SightingInput` (the one way in for text from strangers), the five kinds of key, the tidied name, and our list of platforms that many share. ADR 0014 says what makes two leads the same, and why a hint never joins.

## Acceptance criteria
- [ ] A table of at least 60 made-up pairs (same, different, uncertain), with `co.uk`, two shops on one shop builder, two pages of one social network, a free mail address and a chain: none is joined wrongly, each uncertain one gives its hint
- [ ] `SightingInput` cleans and refuses as L1 says; 200,000 spaces, half characters, hidden characters and `javascript:` links each have a test, the long ones with a time limit; what wasn't parsed isn't a `Sighting`, proven with `expectTypeOf` as in `src/lib/ids.test.ts` (the floor forbids `@ts-expect-error`)
- [ ] `tldts` pinned in the catalog, lockfile diff reviewed, not in any browser file; `src/modules/leads/identity/**` is on Stryker's critical list; ADR 0014 written

## Verification
- [ ] vp test run src/modules/leads/identity
- [ ] pnpm check:task

## Dependencies
None

## Files likely touched
- `src/modules/leads/identity/*.ts`
- `src/modules/leads/record/sighting.ts`
- `docs/adr/0014-what-makes-two-leads-the-same.md`
- `stryker.config.mjs`
- `pnpm-workspace.yaml`
