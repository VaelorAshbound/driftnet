---
id: DN-20
title: "F17: Redactor, logging and the personal-data inventory"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: S

## Description
Redacting logger (cut length first, then emails, tokens, query strings; error text up to the first quote; Drizzle params stripped), used by every module. A typed list of tables holding personal data. Timing tests for long hostile input.

## Acceptance criteria
- [ ] 200,000-char input redacts in < 50 ms
- [ ] Drizzle error with params logs no param values
- [ ] Inventory test fails if a table with a personal-data column is missing from the list

## Verification
- [ ] vp test run

## Dependencies
DN-15

## Files likely touched
- `src/modules/foundation/log.ts`
- `src/modules/foundation/personal-data.ts`
- `test/log.test.ts`
