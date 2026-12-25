---
id: DN-83
title: "L0: A merge waits for the database tests too"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:49:27Z
updated: 2026-12-25T21:49:27Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: S

## Description
CI already runs all of `pnpm check:full` on every PR (DN-8, DN-38), and `main` takes no merge without the `constraints` check. The DB tests run on every PR too, but in the job `db`, which that check doesn't wait for: with them red, a merge would go through. In this module they prove the races, the deleting and the 90 days, so the check has to wait for them. Nothing else in CI changes: new tests of `leads` are picked up by the patterns that are there.

## How
The ruleset on `main` gets `db` as a second required check. GitHub counts a skipped job as passed, which is right here: `db` is skipped only for Dependabot and forks, which get no secrets. So the workflow and the test that pins the `constraints` job word for word stay as they are. The ruleset is a GitHub setting: changed only with the owner's yes, the old one saved in `wi log` first.

## Acceptance criteria
- [ ] `main` asks for `constraints` and `db`; read back from GitHub
- [ ] A new test in `scripts/ci-jobs.test.ts` pins when `db` may be skipped and that nothing in it may fail softly; no assertion on main is changed
- [ ] Seen on a real PR: with a planted failing DB test the merge is blocked, without it it isn't; the run stays under 10 minutes

Instrumentation: exempt, it is no production feature.

## Verification
- [ ] vp test run scripts/ci-jobs.test.ts
- [ ] `gh api` shows both required checks
- [ ] The two CI runs, linked in `wi log`

## Dependencies
None

## Files likely touched
- `scripts/ci-jobs.test.ts`
- `.github/workflows/ci.yml` (its comment only)
