---
id: DN-84
title: The security scan skips the test folder
phase: backlog
priority: medium
origin: DN-68
created: 2026-12-25T23:40:41Z
updated: 2026-12-25T23:40:41Z
---

## Description
`scripts/security.sh` names `src scripts test`, but Semgrep scans nothing in `test/`: without a
`.semgrepignore` of our own it uses its built-in one, which leaves out `test/` and `tests/`.
Measured: 505 files of `src`, 69 of `scripts`, 0 of the 57 tracked files in `test`.

## Acceptance criteria
- [ ] Semgrep reads the tracked files of `src`, `scripts` and `test`, and the script fails when one of the three folders gave no file
- [ ] The finding it hides now is settled: `driftnet-no-raw-html`, `test/browser/harness.ts` line 45

## Verification
- [ ] scripts/security.sh

## Dependencies
None

## Files likely touched
- `.semgrepignore`
- `scripts/security.sh`
- `test/browser/harness.ts`
