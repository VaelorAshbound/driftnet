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

### 2026-12-13T08:06:29Z
Zone setup by cf CLI (owner approved 'run 1-3'): always_use_https off->on, min_tls_version 1.0->1.2 (zone-wide), config rule added for app.runtimedrift.dev (disable_rum, email_obfuscation false) at the end of the zone's config ruleset; existing vaelor/desk rules untouched. Verified: settings read back; TLS 1.1 handshake refused by the server (alert 70 protocol_version, probed with SECLEVEL=0); TLS 1.2 works; http://runtimedrift.dev -> 301 https. Rate limit: zone's single Free rule (another project) already blocks /api/* over 100 req/10 s per IP+colo on every host; left as is. Rocket Loader already off. Billing: Workers Paid, no spend policies; owner deciding on a usage_block limit (pauses all account Workers) and an email alert (owner runs it, email not passed through the agent).

### 2026-12-13T08:10:51Z
Owner set spend limits (read back by cf): Workers usage_block 2000 cents, Durable Objects usage_block 2000 cents, both enabled; no notification policies. Owner informed a block pauses every Worker on the account.

### 2026-12-13T08:14:35Z
Pre-launch check (/agent-skills:ship) on main 7ad084f: check:full exit 0 (539 tests, project coverage 100%, floor guard clean, build, size 111.13 kB gz of 160 kB, e2e 16/16, gitleaks every commit clean, osv 3 findings 0 high+, semgrep 0, zizmor clean, mutation n/a); pnpm audit --prod: none; no TODO/console in src; observability logs+traces 100%, invocation_logs off. Zone: Always HTTPS on, TLS 1.2 min, rate limit (zone rule) on /api/*, app config rule (no RUM/email obfuscation), spend caps $20 Workers/DO. Gaps, non-blocking: axe + Lighthouse rows not yet enforced (PR 3, after deploy, against the live URL); no ADR folder (decisions are in SPEC-foundation and wi logs); no error alerting yet (Observability dashboard watched by hand for the first hour). Rollback plan: first deploy has no previous version, so rollback = remove the driftnet Worker (its custom domain and DNS record go with it), owner OK first; later deploys: void project rollback --platform cloudflare. Trigger: live-check failures that can't be fixed forward in minutes, any 5xx on / or /api/health, any secret or personal data in a response or log. No DB migrations, so no data rollback.

### 2026-12-13T08:19:46Z
Deployed (owner 'Deploy'). 1st try: void deploy stopped before upload, 'Schema drift detected' (empty schema, no db/migrations/: Void's drift check runs drizzle-kit generate on a copy and counts the new empty meta/_journal.json as drift; verified in a scratch copy: second generate is a no-op). Fix on branch chore/dn-6-deploy-lock: void db generate wrote only db/migrations/meta/_journal.json (entries: []), fmt ignore for db/migrations/meta/. 2nd try: exit 0, Worker driftnet live at https://app.runtimedrift.dev (Skipping database migrations). Token: 32-byte base64url generated in-shell, appended to .env as LIVE_HEALTH_TOKEN (43 chars), piped from .env to void secret put HEALTH_TOKEN after void connect --platform cloudflare (secret put defaulted to the hosted Void platform without .void/project.json). void secret list: HEALTH_TOKEN only (no DATABASE_URL). pnpm live-check: all 11 passed. Observability: foundation.request.completed events with requestId/entryPoint/cfRay; trace spans present. void.lock.json written by the deploy (contains the Cloudflare account id, as Void intends; not a secret). Gotchas added (Void deploys).

### 2026-12-13T08:25:02Z
Owner: keep the Cloudflare account id private. void.lock.json untracked before any push (commit amended, never pushed) and git-ignored; AGENTS.md says how a fresh checkout deploys (CLOUDFLARE_ACCOUNT_ID + void connect --platform cloudflare). Verified no tracked file contains the account id.

### 2026-12-13T08:28:27Z
PR #24 merged (squash, 231f1fe) on owner 'Merge'; PR CI green (constraints, db, db-cleanup). Remaining: PR 3 (axe + Lighthouse rows in CONSTRAINTS.md, against the live URL; needs owner label floor-change-approved/DN-6).

### 2026-12-13T08:40:57Z
PR 3 on feat/dn-6-a11y-lighthouse. ffdbbbb: e2e/a11y.spec.ts (axe, all non-experimental rules, every screen x light/dark, violations and incomplete both empty; guard test: every route in routeTree.gen.ts has a screen); found and fixed the router's default 404 (no main, no h1); plants caught: no lang (violation), text over image (incomplete), unlisted route file. ff94de2: Lighthouse CI 0.17.0 (lighthouserc.cjs: default mobile, 3 runs, median-run; perf>=0.95, a11y=1, bp=1), pnpm lighthouse in check:full, pnpm lighthouse:live; found favicon.ico 404 (bp 0.96, local and live), added public/favicon.svg + head link: local 1/1/1, live 1/1/0.96 until redeploy; plant: no lang -> a11y 0.85 exit 1. Slice 3 staged-ready: CONSTRAINTS.md rows moved to Enforced numbers, measured values refreshed, tools; AGENTS.md commands. Floor guard: 4 expected findings (heading-changed, rule-removed x3 from the move); needs owner FLOOR_CHANGE_APPROVED=DN-6 for the local commit and label floor-change-approved/DN-6 on the PR.

### 2026-12-13T08:42:26Z
Owner approved the CONSTRAINTS.md move (axe + Lighthouse rows to Enforced numbers, same bars) after reviewing it in chat, and told the agent to run the commit for them ('You run it'): committed with FLOOR_CHANGE_APPROVED=DN-6 on that instruction.

### 2026-12-13T08:45:59Z
PR #25: owner asked the agent to add the label floor-change-approved/DN-6 for them ('You think you can do it?' after approving the CONSTRAINTS.md move in chat); added with gh as the owner's account.

### 2026-12-13T08:50:28Z
PR #25 CI with the label: floor guard allowed the 4 approved findings; Lighthouse failed: Chrome 'No usable sandbox' on ubuntu-latest (AppArmor userns), chrome-launcher timed out. Fix: chromeFlags --no-sandbox when CI is set (Playwright's default for Chromium); local keeps the sandbox. CI=1 pnpm lighthouse: 1/1/1. Gotcha added.

### 2026-12-13T08:52:35Z
Owner 'Push': commit the CI sandbox fix with FLOOR_CHANGE_APPROVED=DN-6 (same 4 approved CONSTRAINTS.md findings; the guard diffs the whole branch) and push.

### 2026-12-13T08:57:32Z
Owner 'relabel': label floor-change-approved/DN-6 removed and re-added on PR #25 for head c509329 (the CI sandbox fix), so the labeled run covers the reviewed commit.

### 2026-12-13T09:05:02Z
Owner 'fix title': 404 now titled 'Page not found · Driftnet' (WCAG 2.4.2; axe can't judge it). Root head() reads match._notFound (TanStack Router flags the root match on a global 404). e2e/a11y.spec.ts SCREENS carry status + title, toHaveTitle per screen and theme: RED on 404 (got 'Driftnet'), GREEN after; server-rendered HTML has the right title too (curl on vp preview). e2e 21/21.

### 2026-12-13T09:05:49Z
Owner 'Push' (title fix): pushed fd5653f, label floor-change-approved/DN-6 removed and re-added for that head.

### 2026-12-13T09:26:12Z
Owner 'Fix as recommended' (PR #25 review): (1) 404 at any depth: NotFound + pageTitle in src/modules/foundation/ui/not-found.tsx, router defaultNotFoundComponent, root head uses pageTitle(matches); unit tests for top-level, nested, loader notFound() and a real page (RED then GREEN; each half of the condition mutation-checked). (2) scripts/lighthouse-preflight.ts before lhci: refuses busy port (real check: exit 1) and non-200/redirect on live (http:// gives 301: exit 1; https live: 0); ready pattern 'Local:\s+http'. (3) a11y spec asserts prefers-color-scheme matches the theme (removing emulateMedia fails both dark runs); route tree read relative to the spec. (4) CONSTRAINTS Lighthouse row: 'by hand after each deploy' + preflight noted (same 4 approved floor findings, nothing new). Deferred to DN-14: dynamic-route sample URLs. check:task exit 0 (551 tests, 100%), e2e 21/21, pnpm lighthouse 1/1/1. Gotchas added.

### 2026-12-13T09:27:13Z
Owner 'Push' (review fixes): pushed 36acf8d, label floor-change-approved/DN-6 removed and re-added for that head.

### 2026-12-13T09:34:17Z
Owner 'add timeout': checkLive aborts after 10 s (AbortSignal.timeout) and the run exits 2 'did not answer within 10 s'; checkPort needs none (localhost connect is accepted or refused at once). Test RED (hung 5 s) then GREEN; real: live https exit 0, unroutable 10.255.255.1 exit 2 after 10 s. check:task exit 0.

### 2026-12-13T09:35:09Z
Owner 'push' (timeout): pushed 87ea682, label floor-change-approved/DN-6 removed and re-added for that head.

### 2026-12-13T09:42:27Z
Owner 'Merge': PR #25 squash-merged (axe + Lighthouse switched on, 404 page/title, preflight).

### 2026-12-13T09:50:05Z
/ship before deploy of b34a078 (prod runs 231f1fe): GO. code-reviewer APPROVE (0 critical/required); security-auditor 0 crit/high/med, 2 low (GH_TOKEN scope in check:full, live-check lacks /favicon.svg) + info (--no-sandbox on any CI value); test-engineer safe, gaps: favicon untested (M1/M2 survive), preflight exit codes untested (M7), SSR title only checked post-hydration, checkLive non-timeout error path, not-found.tsx comment partly wrong (nested unknown path sets _notFound; status notFound = loader notFound()). None blocks: lighthouse:live after deploy catches a missing favicon (BP). Follow-up PR planned. Infra: no env/db/config/headers/CI/server changes; new deps dev-only. Rollback: dashboard Workers > Deployments > Rollback, or redeploy 231f1fe.

### 2026-12-13T09:50:41Z
Owner 'Deploy': deploying main b34a078 (void deploy --platform cloudflare --skip-migrations, account from env).

### 2026-12-13T09:52:43Z
Deployed b34a078: void deploy exit 0. pnpm live-check: all passed (https redirect, headers on every response incl 404, X-Robots-Tag, /__void/queue+scheduled 404, DB health). /favicon.svg 200 image/svg+xml; /no-such-page 404 titled 'Page not found · Driftnet'. pnpm lighthouse:live: preflight ok, finalDisplayedUrl https://app.runtimedrift.dev/, 1/1/1. axe spec run once against production (scratch Playwright config, baseURL live): 5/5 pass. Observability last 15 min: 46 info, 1 warn = foundation.db.slow 888 ms (Neon wake-up), 0 errors. Acceptance: boxes 1-4 by live-check + earlier o11y check; box 5: Lighthouse live repeatable (pnpm lighthouse:live), axe live one-off; repeatable pnpm a11y:live proposed for the follow-up PR.

### 2026-12-13T10:02:00Z
Follow-up branch feat/dn-6-followup (owner 'follow-up first'), 7 commits, 224 lines, not pushed: 15f0162 favicon e2e (no link fails 1, no file fails 3; live-check favicon step dropped: changing its pinned count 11->12 is an assertion-removed floor finding with no approval path; lighthouse:live covers live); 5139f25 preflight exit codes via child process + network error path (both mutations caught); 9d8fbdb SSR 404 title + nav-back test (server-only wrong title fails both 404 runs), 404 comments corrected after a router probe (root-only notFoundComponent does catch nested paths; with defaultNotFoundComponent _notFound sits on the deepest layout match; loader notFound() sets status); 70d7113 pnpm a11y:live (E2E_BASE_URL, 6/6 live); 9d8efbf zizmor in scripts/zizmor.sh, CI token only on its own step (planted workflow: exit 1); da20270 --no-sandbox only GITHUB_ACTIONS=true and not live; CONSTRAINTS axe row + code-scan row (floor guard clean, same bars). check:task exit 0 (556 tests, 100%), e2e 23/23. Gotchas updated.

### 2026-12-13T10:02:43Z
Owner 'Push': pushed feat/dn-6-followup and opened the follow-up PR.

### 2026-12-13T10:19:36Z
PR #26 review (owner 'Fix as recommended'): 6ffae27 a11y:live own config playwright.live.config.ts (main config local-only again; stray E2E_BASE_URL: still 23 local tests; live: 6 tests 1 file, 6/6 pass); 8c027ec online zizmor as its own CI job (checkout + setup-uv only), zizmor.sh offline unless --online, --online without token exit 2 (checked: offline 0, no-token 2, token 0, exported token without flag stays offline), CONSTRAINTS wording 'only place third-party tooling gets the token'. zizmor low severity: no findings. e2e 23/23, check:task exit 0. Not changed: a11y:live route guard reads local route tree (matches after a deploy from main).

### 2026-12-13T10:24:54Z
Owner 'Push': pushed PR #26 review fixes (bec4694).

### 2026-12-13T10:30:39Z
Owner 'Merge': PR #26 squash-merged as 1c4de2f (follow-up: favicon/preflight/title tests, pnpm a11y:live with its own config, online zizmor in its own job). No deploy needed (src/ comments only).

### 2026-12-13T10:34:04Z
Acceptance, all checked with evidence: (1) live-check: placeholder served, http->https 301; (2) live-check: POST /__void/queue and /__void/scheduled 404; (3) live-check: header list on every response incl the Worker 404, X-Robots-Tag noindex; (4) o11y: health request with requestId and DB connect span (first deploy) and post-deploy query 0 errors; (5) CONSTRAINTS axe row: CI + pnpm a11y:live (6/6 on production from main 1c4de2f), Lighthouse row: CI + pnpm lighthouse:live 1/1/1. Main CI green after #26 (constraints, db, db-cleanup, zizmor). Closing DN-6. Open follow-ups elsewhere: DN-14 (dynamic-route axe screens, shared screen list), DN-30, DN-31, DN-10 service-worker _headers rule.

### 2026-12-13T10:34:04Z
phase: build -> done
