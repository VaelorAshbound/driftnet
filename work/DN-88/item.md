---
id: DN-88
title: Simplify the server part of Leads
phase: review
priority: medium
origin: DN-62
created: 2026-12-26T05:30:54Z
updated: 2026-12-26T05:34:42Z
---

## Description

The drill asks for a simplify pass before each review. On the server part of Leads it was done with its skill only for DN-63. This is that pass over all of it, with the behaviour exactly as it was.

## Acceptance criteria

- [x] What a lead is recognised by, once stored, is in one file, and the question whose site it is exists once
- [x] "Asked to be deleted" is written once
- [x] No cast, no nested ternary and no variable that changes halfway in the places named in the log
- [x] No test changes

## Verification

- [x] pnpm check:task
- [ ] The database tests and the mutation test in CI
