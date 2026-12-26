---
id: DN-90
title: The unit tests and CI are faster again
phase: build
priority: medium
origin: DN-62
created: 2026-12-26T06:16:52Z
updated: 2026-12-26T06:22:36Z
---

## Description

A CI run took 5 min 25 s on `main` (2026-12-26); before Leads it was 3 min 17 s. The two slowest jobs: `e2e 2` (325 s) and `checks` (316 s, of which 235 s are the unit tests). `check:task` takes over two minutes on the laptop for the same reason.

Each test with a database gets the whole schema anew: 20 migrations, 77 ms on the laptop, and more with each new one.

## Acceptance criteria

- [x] A test's database is as new as before: no rows, no changed table, right or function of the test before it, and the owner's role again (tested)
- [x] The migrations run once for a test file, and again only after a test that changed the schema
- [ ] No test is dropped or loosened; the slowest CI job is measured before and after

## Verification

- [ ] pnpm check:task, timed before and after
- [ ] A CI run, timed before and after
