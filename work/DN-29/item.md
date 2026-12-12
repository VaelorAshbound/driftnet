---
id: DN-29
title: "F1b: Checkpoint 0: project context and constraints (CONSTRAINTS.md)"
phase: build
priority: high
parent: DN-3
created: 2026-12-12T12:57:14Z
updated: 2026-12-12T13:04:57Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Checkpoint 0, right after the scaffold. **Context engineering:** a project `CLAUDE.md` and `AGENTS.md` (stack, exact commands, conventions, boundaries: never touch ~/Projects/undertow, private/ stays local, the privacy scan, the legal-name rule; pointers to CAPABILITY-MAP.md, the module specs, tasks/<module>/plan.md, wi and ~/Projects/gotchas.md; the restartable-session handoff: task status and next step always in `wi log`). **Constraints:** run `/agent-skills:constraints` (the `agent-skills:constraint-driven-development` skill) with the owner (at most 4 questions) and write CONSTRAINTS.md: the floor (no new suppressions, no stubs, no skipped/deleted tests, no secrets, the file is never weakened), plus enforced dimensions with the de facto tools: types and lint via `vp check`, gitleaks `--redact`, osv-scanner, Semgrep, dependency-cruiser (module-internal imports and wrong-direction imports per CAPABILITY-MAP.md; replaces a hand-written boundary test), changed-line coverage from Vitest's lcov, the floor guard adapted from the skill's reference. Accessibility (axe) and performance (Lighthouse) rows are written now and switched on in F3, when a URL exists. Scripts: `check:fast`, `check:task`, `check:full`.

## Acceptance criteria
- [ ] CLAUDE.md and AGENTS.md exist, point at CONSTRAINTS.md, and a fresh session can find the next task from them alone
- [ ] CONSTRAINTS.md: every number has a reason; owner reviewed it (checkpoint)
- [ ] Every enforced check fails on a planted violation and passes on a clean control (recorded in wi log)
- [ ] `check:fast` runs in under 5 s; `check:task` in under 90 s

## Verification
- [ ] pnpm check:fast && pnpm check:task && pnpm check:full
- [ ] planted-violation runs per dimension
- [ ] owner review of CONSTRAINTS.md

## Dependencies
DN-4

## Files likely touched
- `CLAUDE.md`
- `AGENTS.md`
- `CONSTRAINTS.md`
- `.dependency-cruiser.cjs`
- `package.json`
- `scripts/floor-guard.*`
