### 2026-12-13T18:36:23Z
Created.

### 2026-12-13T21:48:26Z
Started (/agent-skills:build DN-32; incremental-implementation + TDD loaded). Branch feat/dn-32-sw-hardening. Slice 1, precache per build: the build injects driftnet-<12 random hex> (self.__SW_CACHE_ID, injectCacheId) and sw.ts names the precache precacheOptions.cacheName = <id>-precache-<scope>; cleanupOutdatedCaches deletes the rest on activate. Found: Serwist 9.6 cacheId never reaches the precache (name computed before setCacheNameDetails) - first e2e run caught it; gotcha added. Random, not a hash of the list: a server-only fix leaves the list unchanged. Tests: 5 unit RED->GREEN; e2e 'older build deleted on activate' killed 2 mutants (fixed name, cleanup off). Floor guard flagged rewritten injectPrecache assertions -> kept old tests verbatim, id in its own function. check:task: 786 unit, floor clean. ADR 0002 Decision + Security updated.

### 2026-12-13T21:49:43Z
Slice 2 (M3): e2e 'on a controlled page, pages and /api come from the network' - reload so the page is controlled, two reloads: fromServiceWorker false and a new nonce each; /api/health fetch fromServiceWorker false. Passes on correct code; mutants killed: cache-first navigations (M3), /api through the worker (NetworkOnly route, no request rule).

### 2026-12-13T21:50:51Z
Slice 3 (M1, M2): e2e 'a new version waits while a page is open' (controlled page registers /sw.js?next; after install + 1 s: waiting=next, active+controller=/sw.js) kills skipWaiting:true (M1). Kill e2e now reloads first so the page is controlled, and reloads after: 200, not from the worker, no controller; kills a kill worker without skipWaiting (M2).

### 2026-12-13T21:51:59Z
Slice 4: precacheCheck in scripts/live-check.ts (main runs it after workerCheck): fetches /sw.js, then every listed URL (redirect manual, 15 s timeout); each must be 200; only same-origin paths are fetched (absolute and // URLs reported, not requested); no list fails. 6 unit tests RED->GREEN; 3 mutants killed (// fetched, redirect accepted, empty list passes). Real run vs vp preview: 'pass GET every precache URL (12)'. AGENTS.md command text updated.

### 2026-12-13T21:56:19Z
Slice 5, incident rule: emergency builds (DRIFTNET_SW_KILL=1 -> vite define __DRIFTNET_SW_KILL__) make handleRequest send Clear-Site-Data: "cache", "storage" on pages, not /api (cookies kept: owner stays signed in). live-check fails any answer still sending Clear-Site-Data. ADR 0002 'Removing the worker' rewritten: steps 1-3 + Incident rule (after a suspected XSS the first deploy is DRIFTNET_SW_KILL=1; revoke sessions separately). Tests: 3 entry + 9 live-check RED->GREEN; 2 mutants killed. Real check (scratchpad/emergency-check.sh): emergency build / sends it, /api/health not, /sw.js kill worker; normal build sends none. check:task 804 unit, changed coverage 7/7.

### 2026-12-13T21:57:28Z
Nit fixed: false 'install failed' when a newer worker replaces one mid-install. Per the SW spec Install algorithm the newer worker is registration.installing before the old one's redundant statechange; after a failed install installing is null. Watcher now skips a redundant worker when installing is another worker. 2 unit tests RED->GREEN, 2 mutants killed; e2e 'a worker that fails to install is reported' still passes in real Chromium (rebuilt); service-worker e2e 16/16.

### 2026-12-13T21:58:23Z
Light-mode gesture strip: cause found, not fixable from the page. Chromium issue 575053132 (open, P2): since M155 the WebAPK window background behind the gesture bar is the manifest background_color, ignoring night mode; theme-color only colours the handle; no manifest/page setting; flag web-app-short-edges-cutout-mode fixes it but is off by default. Recorded in ADR 0002 with the owner's Chrome WebAPK choice (and the HyperOS Home screen shortcuts permission). Owner to choose: keep navy background_color (light mode mismatch) or go light (dark mode mismatch + light splash).

### 2026-12-13T22:02:50Z
Owner decisions (2026-12-13, question dialog): device doc stays public; /dev/device as a production page (recommended option). Gesture strip: owner asked 'Can't we colour the strip based on the mode?' -> answered next message (not possible per Chromium 575053132), choice still open. Built: /dev/device now served in production (gate removed, head title 'Device · Driftnet'); e2e/device-page.spec.ts: shows readings + refresh rate, copy, and no non-GET or /api request from the first request on (RED 404 -> GREEN; mutant that POSTs readings killed); a11y SCREENS now 200 'Device · Driftnet' (axe light+dark pass). Comments + device doc updated. check:task 806 unit, changed coverage 12/12; device+a11y e2e 28/28.

### 2026-12-13T22:13:07Z
Owner (2026-12-13): 'Navy, push'. Gesture strip: keep background_color #0b1020 (dark mode right, light mode strip stays navy until Chromium 575053132 is fixed); no manifest change. Push approved: rerun check:full, then push and open the PR.

### 2026-12-14T05:13:24Z
Owner approved (2026-12-14, reply 'Approve' to 'Approve, you run it'): floor exception W2 for assertion-removed in e2e/built-worker.spec.ts, expiring 2026-12-31. Reason: /dev/device now runs in production by the owner's choice, so DN-7's 'the dev-only device page isn't in the build' test contradicts it; e2e/device-page.spec.ts guards what matters now (the page sends nothing). Claude runs the commits with FLOOR_CHANGE_APPROVED=DN-32, for W2 only.

### 2026-12-14T05:15:28Z
check:full green with FLOOR_CHANGE_APPROVED=DN-32 (806 unit, 95 e2e, Lighthouse, security 0 blocking). Pushed feat/dn-32-sw-hardening (12 commits, 660 lines), PR #37. CI floor guard needs the owner's label floor-change-approved/DN-32.

### 2026-12-14T06:01:24Z
Owner ('You do it', 2026-12-14): Claude created label floor-change-approved/DN-32 and added it to PR #37 at head 47733e1.

### 2026-12-14T06:17:46Z
Code-simplify pass (owner ran /agent-skills:code-simplify) on the branch's non-test source: live-check's three request sites share one request() helper (redirect manual + timeout, covered by 3 test files' init assertions); vite.config.ts drops a comment that repeated the EMERGENCY one. Reviewed and left: service-worker.ts watch() (the installing !== worker check is needed: the registration's installing attribute updates in a later task than statechange), entry.ts, server.ts, sw.ts, the plugin's injectCacheId. check:task (with FLOOR_CHANGE_APPROVED=DN-32, W2 only): 806 unit, coverage 100%.

### 2026-12-14T06:18:52Z
Owner 'Push' (2026-12-14): pushed 1f426a9; Claude removed and re-added floor-change-approved/DN-32 on PR #37 at that head.

### 2026-12-14T06:37:32Z
Fresh-context review of PR #37 (agent-skills:code-reviewer): approve, 0 critical/required. Owner 'Fix': (1) ADR 0002 notes that Clear-Site-Data is ignored on worker-answered responses, to re-check before F20; (2) service-worker.ts comment corrected: the spec's job queue installs one worker at a time, the replaced-mid-install guard is defensive (code and its test kept); (4) precacheCheck cancels each fetched body (test RED [true,false,false] -> GREEN); nits: a11y comment, request() moved below the types, precache e2e polls until one cache is left (cleanup-off mutant still fails). Finding 3 (emergency build check) filed as DN-33. check:task 807 unit, coverage 100%; service-worker + a11y e2e 108/108 (3 repeats).

### 2026-12-14T06:38:02Z
Pushed 5c62946 under the owner's 'Fix' (plan included the push); Claude removed and re-added floor-change-approved/DN-32 at that head.

### 2026-12-14T06:45:47Z
PR #37 merged (owner 'Merge'): squash b2363e3 on main, at reviewed head 5c62946. Owner asked whether webperf/a11y audits were needed before merge: no (axe covers /dev/device light+dark; Lighthouse passed in check:full; lighthouse:live and a11y:live run after the deploy). Left for DN-32: deploy (owner approval), live-check, phone check (one ACTIVATED registration, /dev/device in the installed Chrome app).

### 2026-12-14T06:55:36Z
/agent-skills:ship on main b2363e3 (ships a81036a..b2363e3: DN-9 push + DN-32). 3 parallel reviewers: code-reviewer ship (0 crit/req), security-auditor ship (0 crit/high/med; 2 low: endpoint URL in Workers traces vs ADR 0001 wording; scripts/push-spike.ts follows redirects with the token), test-engineer adequate (18 mutants: 16 killed; survivors: emergency define forced false (DN-33), push-spike rate-limit key). Shared optional: pushState says ready while a new worker is installing (confirmed push-spike.ts:80; affects the phone test only). Main CI green. Decision: GO, pending the owner's choice to fix the phone-test items first. Rollback: void project rollback before secrets are uploaded (Cloudflare can reject rollback after a secret change, 10220); else redeploy a81036a from a worktree; worker trouble: DRIFTNET_SW_KILL=1 per ADR 0002.

### 2026-12-14T07:01:08Z
Owner 'Fix first' (2026-12-14) after the ship review. Branch fix/dn-32-ship-findings: 3b274e7 pushState counts installing+active as waiting, page says give it 10 s (tests RED->GREEN; && to || mutant killed by 6); fd480c1 push:spike redirect manual (RED->GREEN); 047c115 rate-limit key test (shared-key mutant killed) + workerd e2e POST /api/spike/push 404 no-store with headers; 54b7b9b precache e2e seeds serwist-precache-v2-<origin>/ too; 97cdf8e ADR 0001 traces note and proof step 1. check:task 810 unit, coverage 100%, floor clean; e2e security-headers+service-worker+push 44/44, axe /spike/push 4/4.

### 2026-12-14T07:20:47Z
Owner 'Merge and deploy' (2026-12-14): #38 merged 8dcef8d, main CI green. Deployed 8dcef8d (pnpm exec void deploy --platform cloudflare --skip-migrations, DRIFTNET_SW_KILL unset): exit 0. pnpm live-check all passed incl. GET /sw.js and GET every precache URL (12); lighthouse:live pass; a11y:live 20/20. Secrets set (values never shown): VAPID_PRIVATE_KEY from private/vapid-private-key, PUSH_SPIKE_TOKEN generated, uploaded and appended to .env. live-check after the secrets: all passed. Left: owner's phone test (one ACTIVATED registration, /dev/device in the installed app, push proof steps), then close DN-9 and DN-32.

### 2026-12-14T07:34:00Z
Phone test 2026-12-14: /dev/device and /spike/push blank in the WebAPK and in a Chrome tab; production fine in Playwright (first visit and worker-controlled), Workers logs show the phone's page loads and no client errors. Cause: Chrome's per-site JavaScript permission was 'Not allowed' for app.runtimedrift.dev on the phone (owner's setting). Gotcha added. Owner re-enables it and redoes the phone steps from step 1 (no worker could register without JavaScript).

### 2026-12-14T07:40:11Z
Phone 2026-12-14: chrome://flags web-app-short-edges-cutout-mode = 'Enabled (Standalone also enabled)' on the owner's phone makes the WebAPK edge to edge: portrait 400x869 (was 801), landscape 869x400 (was 821x332), no black cutout bar. Safe areas then read top 48, bottom 20, left 48 in landscape (0 before). Page content currently sits under the status bar: needs env(safe-area-inset-*) padding. Owner-only app, so the flag is a valid fix for its one device; the app must still work without it (flags can expire or reset on a Chrome update).

### 2026-12-14T07:43:19Z
Phone refresh 2026-12-14: rAF still 60 Hz median and peak with battery saver off, HyperOS refresh rate set to Custom 120 Hz, and both Driftnet and Chrome on the high-refresh app list. Cause is inside HyperOS or Chrome, not the page (measurement uses real rAF timestamps). Decision: stop investigating; design targets smooth at 60 Hz, 120 Hz is a bonus. Device doc's 'power saving' explanation is wrong: fix it in the safe-area PR.

### 2026-12-14T07:56:18Z
Phone checks 2026-12-14: one ACTIVATED registration (serviceworker-internals), /dev/device report received, push delivered through the hardened worker. Gesture strip: owner kept navy (Chromium 575053132); with the short-edges flag the page now draws under the gesture bar. Closing; follow-ups go in the safe-area PR (safe-area padding, device doc, client-error message cut at URL, W1 row removal).

### 2026-12-14T07:56:18Z
phase: backlog -> done
