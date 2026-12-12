### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T14:17:29Z
phase: backlog -> build

### 2026-12-12T14:21:16Z
Found while adding expectLogged: lint warnings don't fail vp check (planted assertion-free test: exit 0). Fixed for vitest/expect-expect (now error, expectLogged registered; plant exit 1, clean exit 0). The general gap (every other warning-level rule) is pre-existing: offer the owner to make all warnings fail.

### 2026-12-12T14:32:43Z
Built and verified locally (2026-12-12), not pushed yet. Evidence per acceptance box:
1. requestId/x-request-id: unit tests (src/modules/foundation/request-id.test.ts) + e2e in workerd (e2e/observability.spec.ts test 1: /, /api/health, /api/nope each carry a UUIDv7 x-request-id and a foundation.request.completed server line with the same id).
2. expectLogged/captureLogs in test/support/logs.ts, used by every DN-20 test; it asserts redaction of all captured lines (log.test.ts 'redaction check' cases for email, token, query string fail).
3. redact.test.ts: 200,000 chars < 50 ms; Drizzle 'Failed query ... params:' error logs no param values.
4. e2e test 2: page throws in Chromium -> POST /api/client-errors 204 -> client.error.reported line with that request id, email shown as [email]. Proven able to fail: reporter removed -> 1 failed.
5. personal-data.test.ts: a table with full_name missing from the inventory fails; stale entries fail. Real Drizzle tables wired in DN-5 (logged there).
Verification: vp test run 149/149 in 18 files; pnpm check:full exit 0 on both branches (A: 15 s, 855 lines; B vs A: 18 s, 797 lines, coverage 100% changed and project, semgrep 0, osv 0 blocking, zizmor clean, size 110.93 kB gzip). check:fast 3.6 s, check:task 5.9 s.
Decisions: client-errors route lives in Hono (src/server/client-errors.ts), not src/routes/api (Hono owns /api/*). Playwright 1.65.2 added now (planned DN-14) because acceptance needs a browser test. Workers Logs + traces at 100%, invocation logs off. Rate limit binding CLIENT_ERRORS_LIMITER 10/60 s per IP, namespace 7341. Fake tokens in tests are assembled at runtime (gitleaks and Semgrep flag literals).
Split for PR size: feat/dn-20-observability-core (redact, uuidv7, logger, request id, fetch) and feat/dn-20-observability stacked on it.
Open for owner: (a) push both and open 2 PRs; (b) floor guard flags 'Measured only' rows as thresholds, so measured values can't be updated: proposal to make the guard skip that section; (c) lint warnings don't fail vp check: proposal to make all warnings fail.
Next task after merge: DN-5.

### 2026-12-12T15:02:36Z
Security review 2026-12-12. Branch fix/dn-20-hardening (stacked on feat/dn-20-observability): 35f9d42 redaction (phone, IBAN, Basic, %40, fragments, redact-then-cut, error name), client reports cut at first quote + frames only, logged at warn, IPv6 /64 rate key; e592717 logger masks secret-named fields, redacts keys, survives throwing getters/Proxy; 31614a8 inventory catches camelCase/plurals/more fields; 950083b docs: traces keep url.full/url.query, secrets in headers rule. check:full exit 0: 198 unit + 2 e2e, coverage 100%, PR size 395. Open for owner: traces at 1.0 before auth lands (M1), WAF rate rule on /api/client-errors at DN-6 (L2), Playwright browser download unpinned in CI (L6, accept). L3 regex CPU ~5 ms worst case: fine on Workers Paid.

### 2026-12-12T15:18:22Z
Merged 2026-12-12 (owner: 'merge'): PR #10 fe529bc, #11 b7e5c40, #12 79a8e8c (squash), after #9 09fa340 (DN-29). Each rebased on main and re-checked (check:full exit 0; final 217 unit + 2 e2e, coverage 100%); CI green on every PR and on main after each merge.

### 2026-12-12T15:18:22Z
phase: build -> done
