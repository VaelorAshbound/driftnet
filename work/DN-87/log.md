### 2026-12-26T04:14:39Z
Created.

### 2026-12-26T04:18:02Z
Built: OWN_TESTS in stryker.config.mjs, runsOf in scripts/mutation.ts (Stryker's testFiles option). check:task 0, 4,003 tests. Proof comes from CI on #237, where platforms.ts and website.ts are mutated.

### 2026-12-26T04:28:31Z
Stryker's testFiles was the wrong tool: CI on #237 showed platforms.ts at 56.68% (114 'survived'). With it, mutant-test-planner.js plans static mutants with mutantActivation 'runtime', so an entry of a list is switched on after the file has loaded and is never seen. Now vitest.mutation.config.ts narrows the tests itself (MUTATION_TESTS). check:task 0. Lists 4 files for identity, the same 228 as vite.config.ts otherwise; no tests at all is an error in Stryker.

### 2026-12-26T05:08:03Z
Merged as #242. On #239 the same thing happened to forget/tombstones.ts: 692 related tests, 2 minutes for the first run, cut off at 45 of 70 mutants with none survived. So forget/ and join/ are vouched for by their own tests too: stricter, and the 70% and the 10 minutes stay. Also from the review: exitOf has tests (a killed run is a 2, never a pass), and the comment in stryker.config.mjs says why. Simplify: read with code-simplification, nothing to take out. Accessibility and web performance: no screen involved.

### 2026-12-26T05:08:03Z
phase: backlog -> review
