---
id: DN-8
title: "F5: CI on every PR: constraints, tests, build (GitHub Actions, public repo)"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Runs on every pull request and every push to main: install, `pnpm check:full` (types, lint, format, unit tests, changed-line coverage, gitleaks, osv-scanner, Semgrep, dependency-cruiser), the floor guard and the constraints guard against the PR's merge base (weakened thresholds, new suppressions, skipped or deleted tests, new exceptions), then `vp build`. Public-repo safety: `pull_request` only (never `pull_request_target`), fork workflows need approval, no secrets on fork runs, actions pinned by commit SHA, `permissions: contents: read`. The DB test job is added by F2 (DN-5) once a database exists. Keep a normal run under ~6 minutes (Actions minutes budget).

## Acceptance criteria
- [ ] Every PR runs the constraints from CONSTRAINTS.md and the build; the check is required on main
- [ ] A planted-violation PR fails for each dimension (suppression, skipped test, weakened threshold, secret-shaped string, wrong-direction import); the clean PR passes
- [ ] No secret value appears in any run log; workflow permissions are read-only
- [ ] A normal run takes under 6 minutes

## Verification
- [ ] open a draft PR and read the run

## Dependencies
DN-29

## Files likely touched
- `.github/workflows/ci.yml`
- `scripts/constraints-guard.*`
