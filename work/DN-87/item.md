---
id: DN-87
title: The mutation test runs out of its ten minutes on the identity code
phase: backlog
priority: high
origin: DN-79
created: 2026-12-26T04:14:39Z
updated: 2026-12-26T04:14:39Z
---

## Problem

CI's mutation test was cut off at 10 minutes on DN-79 (#237). `identity/platforms.ts` has 100
"static" mutants (entries of lists, read once at start), and Stryker reruns every related test
for each: 1,015 by now, most of them with a database. It gets worse with each task of Leads.

## Acceptance criteria

- [ ] Code named in `OWN_TESTS` (`stryker.config.mjs`) is mutated with the tests of its own
      folder only: fewer tests can notice a mistake, so the bar gets stricter, not looser
- [ ] The guarded files, the 70% and the 10 minutes stay
- [ ] No guarded file is left out, whichever part of the matrix it falls in
- [ ] CI: `platforms.ts` and `website.ts` finish within the 10 minutes, at 70% or more
