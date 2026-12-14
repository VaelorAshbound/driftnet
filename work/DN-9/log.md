### 2026-12-12T12:45:58Z
Created.

### 2026-12-13T12:43:00Z
Depends on DN-14's update prompt (review of PR #29): an installed app kept in recents never closes, so a new worker (with a push-handler fix) can wait for days. Either land DN-14's 'update ready' prompt first, or send SKIP_WAITING when no client is visible. Also: check whether notification icon fetches follow the worker's CSP (SW_CSP) with an e2e test.

### 2026-12-13T13:24:38Z
Notification badge: the manifest's monochrome icon isn't used automatically; pass /icons/monochrome-512.png as badge in showNotification, and check it reads at status-bar size (review of the DN-10 manifest).

### 2026-12-13T18:55:07Z
phase: backlog -> build

### 2026-12-13T18:55:07Z
Research (2026-12-13). Candidates: (1) @block65/webcrypto-web-push 2.0.0 (2026-09-03, MIT, provenance, 2 maintainers, 1 dep uint8array-extras 1.6.0 with no deps): WebCrypto only, RFC 8291 aes128gcm, RFC 8292 'vapid t=,k=' header, JWT exp 12 h, pads every payload to the maximum (hides payload length). Default TTL is 60 s: always pass ttl. Urgency low|normal|high, Topic. (2) @pushforge/builder 2.0.5: rejected, its code sends the legacy 'aesgcm' encoding (Encryption/Crypto-Key headers), not RFC 8291 aes128gcm, though its docs say otherwise. (3) web-push 4.0.0: rejected, jws/asn1.js fail on Workers (web-push issue 718). (4) Hand-rolled RFC 8291/8292 (~120 lines): fallback if block65 fails on the phone. Leaning to (1).

### 2026-12-13T18:55:47Z
Owner chose order A: build DN-9 (PR 1 server send + ADR, PR 2 SW handlers + page), then DN-32, then one deploy for both, then the phone test. Approved design: token-guarded POST /api/spike/push, push-service host allowlist, subject https://app.runtimedrift.dev, server stores no subscription; exact secret commands shown before creating.

### 2026-12-13T19:02:30Z
PR 1 (branch feat/dn-9-push-send), 4 commits: 6445269 refactor owner-token; 1f0bcd7 sendPush (block65 2.0.0 pinned; RFC 8291 decrypt test, JWT verify, push host allowlist); 8dba66b POST /api/spike/push (PUSH_SPIKE_TOKEN header, 404 otherwise; 422 bad subscription; 502 UPSTREAM_FAILED); 5882ba1 ADR 0001 + scripts/vapid-keys.ts + pnpm push:spike. VAPID pair made locally: public key in src/lib/vapid.ts, private key in private/vapid-private-key (600, not printed). check:task pass, 100% coverage. Secrets not uploaded yet (owner approval; commands in ADR 0001). Next: check:full, PR, then PR 2 (SW push/notificationclick handlers + /spike/push page).

### 2026-12-13T19:04:11Z
Split for the PR size limit (1235 > 1000): PR A feat/dn-9-push-sender (6445269, 1f0bcd7, ~490 lines), PR B feat/dn-9-push-route stacked on A (8dba66b, 5882ba1 + this log, 748 lines). check:full on B against A: pass (700 unit, 70 e2e, Lighthouse, osv 3 non-blocking pre-existing dev findings: esbuild 0.18.20, minimatch 10.2.6; Semgrep 0; zizmor; mutation not triggered). pnpm audit --prod: none.

### 2026-12-13T19:35:50Z
Review of PR 1 (self-review + 5 mutations; 4 survived): fixed on #34 in c1fdcdd (sendPush redirect manual) and 5166cd8 (PUSH_SPIKE_LIMITER 10/min before token, namespace 7343; p256dh must import as a P-256 point -> 422; tests for topic, endpoint 2048 cap, expirationTime). All 4 mutants now killed. Simplify pass before: 681a167 (SendOutcome one type, on #33), e0ce2ac (src/server/json-api.ts shared helpers), 055df3f (test table). check:full on #34 vs #33: pass (706 unit, 70 e2e, osv 0 blocking, semgrep 0), pr-size 890.

### 2026-12-13T19:56:50Z
Fresh-context review (code-reviewer agent, probes in local workerd 1.20261208.1): claims hold in Node and workerd (redirect manual returns 307 untouched; off-curve/hybrid points refused in workerd). Found: 429 test didn't test order (Required), Node-only hybrid-point 500 (Optional), stale comment. Fixed in 2fbfe61 (atob in try, found by me) and the next commit (token:null in 429 test, 0x04 prefix check, comment + ADR). Mutants for both now fail. check:task pass.

### 2026-12-13T20:15:31Z
PR 2 slice 1 (8e85343, branch feat/dn-9-push-receive): src/sw-push.ts (notificationFor, openFromNotification; in-app paths checked by URL parse after finding '/<tab>/host' escapes a prefix check) wired in src/sw.ts before Serwist's listeners; e2e/push.spec.ts delivers a push via CDP ServiceWorker.deliverPushMessage in full Chromium (headless shell denies notifications). Found: SW_CSP default-src 'none' blocks the notification icon and badge (Chromium: 'Loading the image ... violates img-src'); notification still shows. Proposed fix: img-src 'self' in SW_CSP, needs owner OK (security header + csp.test expectation).

### 2026-12-13T20:17:59Z
CSP: owner chose 'Allow img' (2026-12-13). SW_CSP gains img-src 'self' (src/lib/csp.ts, public/_headers, ADR 0002). Changing the exact-string assertion in src/lib/csp.test.ts trips floor-guard assertion-removed, which FLOOR_CHANGE_APPROVED doesn't cover: added CONSTRAINTS.md exception W1 (assertion-removed, src/lib/csp.test.ts, expires 2026-12-31). The commit runs with FLOOR_CHANGE_APPROVED=DN-9 set by the owner; the PR needs label floor-change-approved/DN-9. RED first: e2e 'the notification's icons load under the worker's CSP' failed with 2 img-src issues per run; green after.

### 2026-12-13T20:24:34Z
PR 2 slice 2 (staged, not committed): /spike/push page. src/modules/foundation/ui/push-spike.ts (pushState, enablePush, keyBytes; replaces a subscription made with another key), push-spike-view.tsx (states checking/unsupported/denied/ready/working/failed/subscribed; Copy + Share of the subscription JSON; ?from=push banner), src/routes/spike/push.tsx (ssr data-only, getRegistration not ready so the dev server doesn't hang). Checks: vp check clean, 762 unit tests, changed-line coverage 74/74, boundaries + secrets pass; e2e push.spec 12/12 (incl. a real Enable click in full Chromium: no push service there, so it shows 'Subscribing failed: AbortError' and offers Enable again) and a11y.spec with /spike/push light+dark pass. Mutations: key-length check was unguarded -> added 'only the start of ours' test, now caught. Floor guard on this branch needs FLOOR_CHANGE_APPROVED=DN-9 for every commit (W1 row is in the branch diff vs origin/main): owner commits.

### 2026-12-13T20:24:44Z
PR 2 split for the 1000-line limit (whole: 1188): PR 2a = feat/dn-9-push-receive (8e85343 handlers + c39226f CSP, 577 lines); PR 2b = feat/dn-9-push-page stacked on it (page, 635 lines, staged for the owner's commit).

### 2026-12-13T20:28:55Z
PR 2 checks on feat/dn-9-push-page (3619d2b): check:full chain minus the floor guard (which passed at the owner's commit with FLOOR_CHANGE_APPROVED=DN-9): 762 unit tests, coverage 100% changed+project, size-limit 111.9/111.7/113.9 kB of 160, Playwright 86/86, Lighthouse / pass, osv 3 findings 0 blocking, semgrep 0, mutation: no money-or-safety file changed. pr-size 2b vs 2a: 640 lines. Lighthouse mobile on /spike/push (3 runs): perf 1, a11y 1, best-practices 1, LCP ~765 ms, TBT 0, CLS 0 (SEO 0.54 = noindex private app, not asserted). Fresh-context review running.

### 2026-12-13T20:33:53Z
Owner instruction 2026-12-13 ('You run it'): Claude ran the PR 2a review-fix commit (e81b211) with FLOOR_CHANGE_APPROVED=DN-9, for DN-9's already-approved W1 only. Review fixes from the fresh-context reviewer: focus before navigate, cut by code point, waitUntil/body/most-recent-window tests (6 surviving mutants now caught). feat/dn-9-push-page rebased onto it.

### 2026-12-13T20:36:22Z
PR 2b review fixes staged and committed by Claude under the owner's 'You run it' (same DN-9 W1 scope): waiting state, rejections become 'failed', permission asked first via Promise.all, route uses serviceWorker.ready (10 s cap, PROD only), ADR 0001 proof steps. Reviewer's first-visit race did not reproduce (data-only page mounts after the root registers); kept ready for the installing-worker case, comments say so. Checks: 776 unit, changed coverage 79/79, e2e push+a11y 34/34, secrets/boundaries pass, pr-size 2b 795.

### 2026-12-13T20:44:16Z
code-simplify pass on PR 2 (owner ran /agent-skills:code-simplify): one commit a830591-amended on feat/dn-9-push-page (local, not pushed): copyMessage -> sendStatus (it carried Share failures too), subscribed() as a function declaration like failed(). Rejected: helper for the twice-used subscription lookup (two uses), dropping startsWith('/') in inAppPath (guarantees a path; the type relies on it). Worker code (PR #35) unchanged. Checks: vp check, 776 unit (100% coverage), build, push e2e 14/14.

### 2026-12-13T20:50:27Z
Gap fix (owner: 'Fix gap'): Copy/Share outcomes were untested in the route. Moved into copySubscription/shareSubscription (push-spike.ts), tests first (5 RED -> GREEN), route calls them. 3 mutants (no AbortError check, share never fails, copies nothing) all killed. Checks: 781 unit, changed coverage 88/88, build, push+a11y e2e 34/34.

### 2026-12-13T21:15:12Z
Owner ran /agent-skills:review (code-review-and-quality skill loaded): approve, 0 critical/required. Optional 1 fixed (owner: 'Fix 1'): view test now proves Share/Copy hide without the browser API (2 mutants that survived now killed). Nits left: fixed 1 s wait in the CSP e2e (no load event to wait on), W1 row can go after merge, 10 s timer not cleared.

### 2026-12-13T21:34:04Z
PR 2 merged: #35 -> 61243c2, #36 -> 2e75f29 (rebased onto main, tree identical to the reviewed fbc832d, CI green after relabel). Local branches deleted. Remaining for DN-9: DN-32 hardening, deploy (owner approval), secrets VAPID_PRIVATE_KEY + PUSH_SPIKE_TOKEN (ADR 0001 commands, owner approval), phone test (ADR 0001 Proof steps 1-5). Follow-up nit: remove CONSTRAINTS.md W1 row (tightening) after DN-9.

### 2026-12-14T07:20:47Z
Deployed with DN-32 at 8dcef8d (2026-12-14); VAPID_PRIVATE_KEY and PUSH_SPIKE_TOKEN set as Worker secrets. Next: ADR 0001 Proof steps on the phone.

### 2026-12-14T07:50:27Z
Phone 2026-12-14: /spike/push first said unsupported. Workers logs had client.error.reported kind serviceworker 'NotSupportedError: Failed to register a ServiceWorker' on every load: Chrome's global 'On-device site data' was set to block. Owner added a site exception for app.runtimedrift.dev; page then subscribed (FCM endpoint). Note: the client error message is cut at the URL, losing Chrome's reason: check redaction in the safe-area PR.

### 2026-12-14T07:55:01Z
Phone 2026-12-14T07:54Z: pnpm push:spike -> Worker 200 sent, FCM 201. Notification arrived on the locked phone, titled Driftnet with the app icon and body 'Push works: this came from the Worker.' Remaining: tap opens the deep link; one ACTIVATED registration.

### 2026-12-14T07:56:18Z
Phone 2026-12-14T07:54:58Z: tapping the notification opened /spike/push?from=push in the installed app (Workers log). chrome://serviceworker-internals: one registration, scope /, ACTIVATED, sw.js version 1. Acceptance met; closing.

### 2026-12-14T07:56:18Z
phase: build -> done
