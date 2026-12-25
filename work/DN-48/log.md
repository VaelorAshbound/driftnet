### 2026-12-24T08:38:27Z
Created.

### 2026-12-24T09:36:02Z
phase: backlog -> ship

### 2026-12-24T09:36:02Z
title: CI faster: app tests in 3 parts on 4 workers, mutation on 4 processors, no 90 s wait for a stuck download -> CI faster: e2e in three parts, no 90 s wait for a stuck download, no test that fails by chance

### 2026-12-24T09:36:02Z
A CI run took about 4 minutes. It now takes a little over 3, and no longer fails by chance on a
short animation. No test, threshold or limit was removed or loosened.

| | Before (three runs on `main`) | Now (three runs) |
|---|---|---|
| Whole run | 3 min 45 s to 4 min 3 s | 3 min 0 s to 3 min 19 s |
| Slowest e2e part | 3 min 40 s to 3 min 57 s | 2 min 54 s to 3 min 12 s |

- **e2e in three parts** instead of two, as `CONSTRAINTS.md` says to do when they grow.
- **A Chromium download that hangs** is stopped after 30 s, then 60, then 120, instead of 90 each
  time. It normally takes 4 s, and one that hung cost a run 90.
- **A test that failed by chance** (also DN-45): the dialog's 150 ms exit was over before the test
  looked. Reproduced with a 200 ms stall. The tests now read an animation the moment it starts, and
  still check the same durations and curves. The sheet and the toast get the same fix; a sheet that
  slides under reduced motion still fails.

**Tried and left out**
- Four browsers on a machine instead of two: about 30 s faster, but one swipe test then saw an empty
  screen for a frame. The machine was starved, and a result has to be trustworthy.
- More processes for the mutation test: ten runs, no difference.
- A third part for the component tests: one file alone takes 1 min 53 s, so nothing gets shorter.

**What makes runs take 10 minutes** is something else: GitHub runs 20 jobs at a time for us, and ten
stacked pull requests pushed together are about 100. The remedy is to push a stack once, when it is
finished, and one branch after another.

### 2026-12-24T10:17:17Z
Owner approved exception W6 on 2026-12-24 ("Yes", after: a check that changes our code on purpose needs its own job in three parts to stay under 10 minutes; two lines in the test that guards our CI setup change; I fill in the approval). It covers scripts/ci-jobs.test.ts only: the number of parts of check:full (4 to 5) and the list of jobs in parts (mutation joins). Threshold, time limit and files stay.

### 2026-12-24T10:27:27Z
The mutation test runs in three parts (`pnpm check:mutation --shard`). Tried on PR #123's code in run 51564287494: all 316 mutants (89 + 122 + 105), scores 89.89, 91.80 and 86.67% against 70, jobs of 3 min 56 s, 6 min 54 s and 4 min 48 s. In one job it was cut off at 10 minutes, at 144 of 316.

### 2026-12-24T10:38:07Z
A separate reviewer looked at PR #122. Fixed: the three mutation parts compared with `origin/<base>`, which can move while a run waits, so in a stacked pull request a file could fall between them; they now compare with the merge commit's first parent, and a test pins it. `started()` also keeps the element's place and scale, waits ten frames instead of a second, and fails when nothing starts. Proof: with a 400 ms stall in every one, 81 of 81 pass; with the sheet's reduced motion taken out as well, two fail.

### 2026-12-24T12:39:19Z
Merged; CI on main (e4dadaf) green.

### 2026-12-24T12:39:19Z
phase: ship -> done

### 2026-12-25T04:45:55Z
Owner approved on 2026-12-25: PR size doesn't count Drizzle's snapshot files ('Sure just for database snapshot files', after: a tool writes them and they alone are over our 1,000-line limit). Only db/migrations/meta/*_snapshot.json; the numbers 300 and 1000 and everything else stay. New test, seen red with the old rule. The floor guard says nothing about this edit: it reads numbers and removed rules, not words that make a rule narrower.
