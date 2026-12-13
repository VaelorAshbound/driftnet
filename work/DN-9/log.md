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
