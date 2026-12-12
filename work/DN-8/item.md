---
id: DN-8
title: "F5: CI: GitHub Actions with Neon branches per run"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Workflow: install, vp check, vp test run, build, DB suite on a fresh branch in a separate empty Neon CI project (scoped key), branch created/reset/deleted by our own script with ::add-mask:: (never the create-branch action outputs), deletion in a separate job. Shard DB tests by file list.

## Acceptance criteria
- [ ] A PR runs check, unit, build and DB tests green
- [ ] No secret appears in any log (grep the run logs for the password)
- [ ] CI branch is deleted even when tests fail

## Verification
- [ ] open a draft PR and read the run

## Dependencies
DN-5

## Files likely touched
- `.github/workflows/ci.yml`
- `scripts/ci-neon-branch.ts`
