### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T13:25:04Z
From DN-29: switch on the two rows in CONSTRAINTS.md 'Switched on in DN-6' as written: axe (0 violations, 0 incomplete, every screen, both themes, @axe-core/playwright) and Lighthouse mobile (Performance at least 95, Accessibility and Best Practices at least 100). Move them into 'Enforced numbers' in the same PR.

### 2026-12-12T13:47:26Z
From DN-8 (ci-cd-and-automation skill): the deploy needs a rollback path (void deploy of a previous version, or Workers versions rollback) documented and tried once, plus a deploy workflow that runs only after constraints pass on main.

### 2026-12-12T15:04:27Z
From DN-20 security review, owner approved 2026-12-12: add a Cloudflare WAF rate-limiting rule on /api/client-errors (blocks before the Worker runs: no request cost, no log line).

### 2026-12-12T19:28:24Z
phase: backlog -> build

### 2026-12-12T19:28:24Z
Plan approved by owner (go): PR 1a hardened entry (header list in Worker + _headers with agreement test, X-Robots-Tag + robots.txt, Smart Placement, drop-trailing-slash, app.runtimedrift.dev route, Void patch removing /__void/queue and /__void/scheduled with text test, /api/health rate limit); PR 1b strict CSP with per-request nonce (TanStack ssr.nonce) + e2e violation check; PR 2 first deploy after security audit, owner runs login and approves each command, live check script + Observability check; PR 3 axe + Lighthouse rows switched on (owner label). Decisions: HSTS on for app.runtimedrift.dev only, max-age 1 year, no includeSubDomains, no preload; Lighthouse on every PR against the built app behind compression, plus against the live URL after each deploy.

### 2026-12-12T19:35:19Z
PR 1a done on branch feat/dn-6-hardened-entry (5 commits, not pushed): d2f697f security headers (src/server/security-headers.ts + entry.ts + public/_headers + robots.txt, e2e/security-headers.spec.ts); 03976d5 /api/health rate limit HEALTH_LIMITER 30/min per IP, shared rateLimited() in src/server/rate-limit.ts; 484c763 void.config.ts routes app.runtimedrift.dev custom_domain, placement region aws:us-east-1 (deviation from spec's Smart Placement: Smart needs multi-location traffic, one owner gives one location; Neon is aws-us-east-1), html_handling drop-trailing-slash, test/worker-config.test.ts; e872475 pnpm patch void@1.14.0 drops /__void/queue and /__void/scheduled from generateWrapperSource, test/void-patch.test.ts (original package has both routes, test fails there). Known exception: GET /__void/ready stays (Void deploy polls it) and answers outside our fetch, so without the header list; JSON {ready, versionId}. Verification: pnpm check:task 400 tests, changed-line coverage 100%; pnpm test:e2e 5 passed. Next: PR 1b strict CSP with nonce.

### 2026-12-12T19:45:28Z
Owner approved (2026-12-12, 'approve region, fix all'): placement region aws:us-east-1 instead of SPEC-foundation's Smart Placement; fix all review findings on PR #20.

### 2026-12-12T19:45:53Z
Correction: owner changed their mind (2026-12-12, 'actually smart placement yea'): use Smart Placement as the spec says, not the region hint. Still fix all other review findings on PR #20.

### 2026-12-12T19:48:03Z
Review fixes on PR #20 (4 commits, not pushed): 87887a2 Smart Placement (owner) + html_handling comment; d40d1f3 rateLimited() sets cache-control no-store; 5ebc3c5 e2e/built-worker.spec.ts checks dist/server/wrangler.json (routes, workers_dev, preview_urls, placement smart, ratelimits, assets without binding/run_worker_first; fails on a changed build, checked); 5c525e1 headers set in place (one copy) + security-headers comment caveat. check:task 400 tests, changed lines 100%; test:e2e 7 passed.

### 2026-12-12T19:52:41Z
PR #20 (PR 1a) squash-merged as 7ade615, branch deleted, main CI green. Next: PR 1b strict CSP with per-request nonce.

### 2026-12-12T19:57:20Z
PR 1b done on branch feat/dn-6-csp (not pushed): 5b8d2e7 src/lib/csp.ts (pageCsp(nonce), NO_CONTENT_CSP, newNonce), entry sets NO_CONTENT_CSP when no policy, _headers too; 72ca60e router ssr.nonce via createIsomorphicFn + root route headers pageCsp, e2e/csp.spec.ts. Zod is not in the client bundle yet: when it arrives, the jitless global needs a nonced inline script (gotchas 'Zod's eval test under a strict CSP'); the violation e2e will catch it. Verification: check:task 410 tests, changed lines 100%; test:e2e 12 passed; vp dev loads / with 0 CSP errors. Next: PR 2 (security audit, first deploy).

### 2026-12-13T06:19:55Z
PR 1b review fixes (PR #21): RouteError as defaultErrorComponent (classes only, no error text, reload link) + root shellComponent; Cache-Control: private, no-store on pages; e2e asserts no unsafe-/wildcard and csp-nonce meta = header nonce. Deferred: /sw.js CSP rule noted on DN-10; CSP reporting + Trusted Types report-only filed as DN-31. Gotcha added: 'React style under a strict CSP'. Deviation: the error page is tested by a server-rendered loader crash in Vitest, not e2e, so production gets no deliberately throwing route. Verification: pnpm check:task 415/415, changed lines 10/10, project 100%; pnpm test:e2e 12/12; vp dev smoke on :3517 (headers, h1, no style=). Not pushed.

### 2026-12-13T06:29:09Z
Hydration check (owner asked before merge): new e2e asserts no console errors, warnings or page errors on / and /no-such-page (only the 404 page's own load is allowed). It caught 'Unrecognized feature: browsing-topics' on every page (Topics API pending removal per MDN; Chromium no longer knows it, and it would cost Lighthouse Best Practices 100), so browsing-topics is dropped from Permissions-Policy in security-headers.ts and public/_headers. A planted mismatch ({typeof window}) fails the test. check:task 415/415, 100% changed lines; e2e 14/14.

### 2026-12-13T06:42:18Z
PR 2 started on feat/dn-6-first-deploy. Live check: scripts/live-check.ts (pnpm live-check), 11 tests, 3 planted mutations caught; against vp preview 7/9 pass, the 2 deploy-only checks (http->https redirect, /__void/ready) fail locally as expected. Security audit (security-auditor agent, d37ff11): verdict 'deploy after fixes', 0 critical/high. M1 per-IP limits don't cap cost (fix: zone WAF rate-limit rule + billing notifications); L1 public health keeps Neon awake and shows DB status; L2 zone HTTPS/TLS settings; L3 /__void/ready without headers (accept); L4 minimumReleaseAge not set explicitly. Info: no-store on non-page responses, strict JSON content-type, immutable /assets cache, DN-30 notes (role-level statement_timeout; revoke pg_sleep EXECUTE), never set a DATABASE_URL secret on the Worker (void/db prefers it over HYPERDRIVE). Awaiting owner decisions.

### 2026-12-13T07:18:42Z
PR #22 review (code-reviewer agent): approve with changes, 0 critical. Fixed: R1 live check sends the token only over https/loopback, --origin parsed to its origin (bad URL exit 2); R2 TLS minimum is a manual dashboard check (Node fetch always negotiates TLS 1.3), PR text and AGENTS.md say so. Optional fixed: denial reason logged (no-secret/weak-secret/mismatch, logs only), one API_NOT_FOUND body (src/server/not-found.ts), uptime monitors use /api/health only (comments + spec), token tests for first/last-character and longer tokens (3 compare mutations caught), fake app fails any route that receives the token (2 leak mutations caught), new live checks (/assets/ immutable cache, no /cdn-cgi/ injection, /__void/ready body), token renamed LIVE_HEALTH_TOKEN so the local Worker never takes it as HEALTH_TOKEN. Skipped: Hono timingSafeEqual (async, breaks the fake-timer timeout test; ours is short and tested). Evidence: check:task 467 tests, changed lines 100%, floor guard clean; e2e 16/16; live-check vs vp preview 8/11 with the 3 expected local failures. Commits c1a9507, 501f733 (not pushed). Owner step change: the production token goes in .env as LIVE_HEALTH_TOKEN (and as the Worker secret HEALTH_TOKEN).

### 2026-12-13T07:28:26Z
Second review of #22 (fix commits): approve with changes, 0 critical. Fixed: R-A page check now requires the nonce on every <script> (Web Analytics beacon loads from static.cloudflareinsights.com, so the /cdn-cgi/ check alone missed it); R-B token pinned to https://app.runtimedrift.dev or loopback; args exactly none or --origin <URL> (else exit 2); isHome flag; 'home page not loaded'; stricter /assets/ pattern; ready "true" string test; denial logs never contain the sent value. Evidence: check:task 484 tests, changed lines 100%, floor guard clean; e2e 16/16; live-check vs vp preview 8/11 with the 3 expected local failures, real build passes the nonce rule; 6 planted mutations caught. Not pushed.

### 2026-12-13T07:31:20Z
PR #22 CI failed on pr-size: 1081 changed lines (fail at 1000). Split: the live check (scripts/live-check.ts + test, package.json script, AGENTS.md entry, ~705 lines) moves to its own PR, opened after #22 merges; its files are kept on local branch dn-6-live-check-source (5ad9c8a). #22 keeps the hardening and the health split. The live check is only needed after the deploy, so the order stays: merge #22, merge the live-check PR, then deploy.

### 2026-12-13T07:45:28Z
Live-check PR (branch feat/dn-6-live-check, from main d707c34 after #22 merged): reviewed (approve with changes, 0 critical). Fixed: malformed token never printed (format + length check, error scrub), per-route expectation tests, exact nonce attribute, style tags, repeated nonce fails, accept text/html, 15 s timeout, robots cache header, default port only, pnpm -- accepted. Evidence: check:task 539 tests, floor guard clean; 17 planted mutations caught; live-check vs vp preview 8/11 with the 3 expected local failures; multi-line token run printed no part of it. PR size 994 (limit 1000). Not pushed.
