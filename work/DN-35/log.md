### 2026-12-14T18:53:19Z
Created.

### 2026-12-14T18:54:45Z
Flaky e2e/service-worker.spec.ts:143 ('a new version waits while a page is open'). Cause: after reload the app's own register('/sw.js') (__root.tsx useEffect -> foundation/ui/service-worker.ts) could land after the test's register('/sw.js?next') and install /sw.js again, so waiting was '/sw.js'. Before: 4 of 20 runs failed on a clean worktree of origin/main. Fix (test only): an init script wraps ServiceWorkerContainer.register and exposes a promise for the app's first call; the test awaits it before registering the next version. No assertion changed. After: 60 of 60 passed (--repeat-each 30, both projects). Mutant: src/sw.ts skipWaiting true -> 6 of 6 fail, so the test still guards ship check M1.

### 2026-12-14T18:58:37Z
Lint (unbound-method) wanted the register reference bound: now navigator.serviceWorker.register is wrapped on the instance with .bind. Re-verified: 60 of 60 pass; skipWaiting mutant 6 of 6 fail. pnpm check:full exit 0 (815 unit, e2e 113 passed, PR size 34). PR next.

### 2026-12-14T19:04:21Z
phase: backlog -> review

### 2026-12-14T19:04:21Z
Fresh code review (agent, diff only): approve. It reproduced the race independently (app register delayed 400 ms: old test 3/3 fail, new test 6/6 pass). Applied its optional items: resolve only on the app's register('/sw.js'), 5 s timeout with a clear error instead of the 30 s test timeout, rename the resolver. Re-verified: 60/60 pass; skipWaiting mutant 6/6 fail; vp check clean.

### 2026-12-14T19:22:59Z
phase: review -> done

### 2026-12-14T19:22:59Z
Merged as #41 (065d936, squash) on the owner's instruction 'you do it'. Done: 60/60 runs pass, skipWaiting mutant fails, CI green.
