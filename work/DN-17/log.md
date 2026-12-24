### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T12:51:24Z
Create the Turnstile widget via the Cloudflare API (owner logged in to Cloudflare).

### 2026-12-23T17:31:12Z
From DN-15's review: auth goes on implement(contract).use(auth), before the input check; every contract declares .output(); the RPC handler passes no context yet (RpcRouter's type says so), so ownerProcedure's headers and publicProcedure's requestIp must be added to createRpcHandler.

### 2026-12-24T06:06:18Z
phase: backlog -> build

### 2026-12-24T06:13:02Z
Split into small PRs: (1) Better Auth 1.7.31 and its six tables; (2) the server: allow-listed /api/auth endpoints, required TOTP, sign-up 403, rate limits, events; (3) session check: ownerProcedure, publicProcedure, session.current, RPC context; (4) pnpm owner:create; (5) the sign-in screen, Turnstile, e2e; then a security review. 1.7.31, not 1.7.32: that one was hours old (one-day rule). Void shipped 1.7.30, so the pin moves its copy too: one copy, no new package.

### 2026-12-24T06:13:02Z
PR 1 decisions: one-owner rule and no INSERT/DELETE on users, accounts, two_factors for the app role live in the database, so a sign-up hole in the code still can't make an account. sessions.method (passkey | password) is NOT NULL without a default: a new way in must say which it is. No index on two_factors.secret (Better Auth's docs suggest one, its code never looks up by it). For DN-19: setting up a NEW authenticator from the web needs INSERT/DELETE on two_factors back; new backup codes only need UPDATE.

### 2026-12-24T06:20:36Z
pnpm owner:create (built before the server, which needs an account to test with). Writes users, accounts, two_factors itself with Better Auth's own hash and encryption, checked by signing in through an unchanged Better Auth: 1.7.31 gives databaseHooks a null context outside a request, and its enable endpoint needs a session. Uses MIGRATE_DATABASE_URL like db:migrate. For the live app it makes a new BETTER_AUTH_SECRET and pipes it to void secret put; asks to type live first, and never replaces it when an owner exists (the authenticator's key is encrypted with it). QR code: uqr 0.1.3 (dev only, no dependencies, no install script). Tried in a real terminal against dev, stopped before saving: password never on screen, QR code read back with a separate reader.

### 2026-12-24T06:29:13Z
Server: event names are hyphenated with three parts, as the logger requires (foundation.sign-in.succeeded / failed / refused / rate-limited / password-accepted, foundation.sign-up.refused, foundation.sign-out.completed), not auth.sign_in.succeeded from the acceptance list. Better Auth is made anew for each request: a promise one Worker request started can't be awaited by another. Its queries go through timedQuery (its own errors quote the values). Its console output goes to our logger, message only. SIGN_IN_LIMITER (Cloudflare, 20 a minute) answers before the database is asked. auth/ and src/server/auth.ts are now in the mutation list. Real Worker against dev: sign-up 403, unlisted 404, five wrong passwords 401, the sixth 429, sign-out 200. Neon, app role: of twelve guesses at once five are heard.

### 2026-12-24T06:49:02Z
Session check (PR #113): middlewares ownerOnly / openToAll instead of ready-made builders, because procedures come from a contract; test/access.test.ts fails for any that starts with neither. ownerMiddleware for Start server functions comes with the sign-in screen, its first user. End-to-end tests now have their own Postgres (PGlite behind scripts/lib/postgres-port.ts) with a made-up owner, no secret in CI (ADR 0007). Mutation testing uses four processes on GitHub: with two, sign-in took longer than the job's 10 minutes.

### 2026-12-24T06:52:45Z
Turnstile on the server: Better Auth's captcha plugin on /sign-in/email only (its default list also names endpoints we don't open). A real key also checks the token's action (sign-in) and host; the published test key's answers name neither, so it skips both. No key or no answer from Cloudflare = nobody gets in with a password. DN-19's reset request must be added to its endpoints. The live check should prove the live key is a real one: a made-up token must get 403 (with the sign-in screen's PR).

### 2026-12-24T08:03:14Z
PRs #109 to #121, stacked, none merged. #109 Better Auth 1.7.31, #110 the six tables, #111 pnpm owner:create, #112 the server's allow-listed endpoints, #113 session check, #114 e2e database and owner, #115 Turnstile, #116 what the screen asks, #117 its state machine, #118 the screen, #119 e2e and Lighthouse start signed in, #120 no page without signing in, #121 a page leaves when its sign-in no longer counts.

### 2026-12-24T08:03:14Z
Decisions: the sign-in screen is a state machine outside React (flow.ts); the card hangs from 16% so nothing above an error moves; the screen and its e2e test wait up to 20 s (Turnstile's first trip takes 4 to 4.5 s). Pages open on the cookie's signature, without the database; data asks the database on every call (ADR 0008). ownerMiddleware for server functions comes with the first one that reads data. The first oRPC client in the browser must turn UNAUTHORIZED into the way to the sign-in page (session-watch.ts does it for session.current).

### 2026-12-24T08:03:14Z
Mutation test: 80.2% (at least 70). Test files run in processes (forks) and start their database from a saved copy: checks job 8 min 40 s on #115 (9 min 22 s before), 8 min 12 s on #120, limit 10. Local: check:task 0 (1,776 tests, changed lines 100%), e2e guard, sign-in, auth, csp, headers, push, install, service-worker, refresh. Lighthouse 100/100/100 for Today and /sign-in. Still to do: simplify, code review and security audit of the stack (both running), the real Turnstile widget and a live check that a made-up token is refused, owner:create on production, merge, deploy.

### 2026-12-24T09:24:45Z
Both reviews (code review, security audit) and a second security look at the fixes: all findings fixed or accepted. 0 critical, 0 high in all three.

Fixed after the first two:
- medium: guesses at the second step sent at the same moment got past "ten wrong codes lock it". One try at a time now (a transaction-level advisory lock), proved on Neon with two connections.
- low: a TOTP code counts once; calls that can't succeed don't wake the database (one with a made-up token still does: Better Auth counts it there first); the published Turnstile test key counts as none on the live app; `%` in an address is a 404; signed-out requests for a page's files get 401; the app's role can't update `users` or `accounts`; the runbook and the screen say what "Trust this device" really does.
- the screen goes back to the password after five wrong codes, and takes a backup code without its dash.

Fixed after the second look:
- the runbook's "make the account again" would have worked on the development database: it now carries the whole command for the live one, and deletes in the safe order.
- `live-check` fails while `LIVE_SITE_KEY` is empty, and says that only a real sign-in proves the secret key right.
- a sign-in that dies halfway gives its turn back after ten seconds; the test key counts as none with a dot after the live host too; tests for how long a used code is remembered and for the library's log lines.

Accepted: the app's role can still update every column of `two_factors` (DN-19 needs most of them; narrow it there); a guess isn't counted when the write after it fails (nobody gets in, and an attacker can't cause it).

Checked on the top branch: `check:task` exit 0 (1,819 tests), `test:db` 21/21 on Neon, `pnpm -s live-check` against the built Worker (Turnstile line fails with the test key, as it should), e2e on the built Worker: auth 4/4, sign-in 3/3 on desktop and phone size, guard 4/4. `/sign-in` 155.9 kB of 160.

Before the deploy, the owner's part: the real Turnstile widget (site key into `LIVE_SITE_KEY`, secret as `TURNSTILE_SECRET_KEY`), `pnpm owner:create` for the live database, one real sign-in afterwards.

### 2026-12-24T12:22:58Z
PR #125's checks failed once: 'ten wrong ones are ten' expected the first two of five simultaneous guesses to be the ones looked at, but they overtake each other (401, 429, 401, 429, 429). The app was right: two looked at, three refused. The test now counts, and tries the right code after them (429). Shuffled on purpose: the old one fails, the new one passes 15 of 15; with the one-at-a-time lock taken out it fails (five looked at).

### 2026-12-24T12:39:19Z
All 16 pull requests merged (#109 to #121, #123 to #125), CI on main (e4dadaf) green. Open: the live Turnstile widget and its key, pnpm owner:create on production, the deploy, one real sign-in.

### 2026-12-24T12:39:19Z
phase: build -> ship

### 2026-12-24T12:46:14Z
The live Turnstile widget exists: 'driftnet', managed, app.runtimedrift.dev only, no pre-clearance. Made through Cloudflare's API with the owner's go-ahead; in the same call its secret went into the Worker as TURNSTILE_SECRET_KEY and was never shown. The live app still answers 200. Still to prove after the deploy: one real token (the owner's sign-in) and live-check's refused one.

### 2026-12-24T12:49:41Z
Ready check before the deploy: the live database is empty (no tables; roles app and driftnet_owner exist), four migrations wait. `void secret` and `void deploy` use cf's login from the laptop's password store, which is locked: they hang until the owner unlocks it. Unlock first, then owner:create and the deploy.

### 2026-12-24T12:53:49Z
#127 merged. The owner asked for the two rounds that were still open: simplification (listed as to do, never done) and an accessibility audit of the sign-in page by a separate agent. Both go into one pull request.

### 2026-12-24T13:13:21Z
Accessibility audit of /sign-in by a separate agent (WCAG 2.2 AA, Chromium's accessibility tree, no real screen reader): 0 critical, 2 serious, 2 moderate, 5 minor. Fixed: an error is an alert when the focus is in its field already (Enter), else its description; expired, too many codes and signed out are part of the field you start in; a try waits 15 s for Turnstile, not 44; 'Signing in…' and 'You can try again now.' are said; the 6 digits fit at 200% text; noscript. Left: autocomplete=one-time-code on the backup code field (a backup code is one too; a test holds it), notes stay above the button (the form would jump), Enter during the wait says nothing new. Not done: a pass with a real screen reader or TalkBack (the owner won't, told so).

### 2026-12-24T13:31:50Z
PR #128 reviewed by a separate agent: 1 required, 1 optional, 1 nit, all fixed. The required one was mine: after the 15 seconds the page restarted Turnstile, so on a weak connection (a check of 20 s or more) nobody would ever get in. Now only the try gives up; the check goes on and its token is for the next press. check:task 0 (1,849 tests, changed lines 42/42), browser tests 28/28, e2e sign-in 3/3, blocked frame told after 15.3 s.

### 2026-12-24T13:49:17Z
#128 merged (main e2ec416, CI green). The owner, on their phone, said 'Yes deploy' after seeing the exact SQL (sent as a file) and the plan: a temporary Cloudflare login approved from the phone and kept apart from their own, a one-time page through a quick tunnel in place of the terminal for owner:create, the four migrations on production, then the deploy and one real sign-in.

### 2026-12-24T14:06:19Z
Sixth deploy, 2026-12-24 14:04Z, with the owner's 'Yes deploy': code e2ec416, version e7f38598. Way back: 'pnpm exec void project rollback 676207fd --platform cloudflare' (the code before sign-in; its database needs nothing undone). Before it: the four migrations on production (7 tables, app role 120 connections and 10 s, users read-only for it), BETTER_AUTH_SECRET set, the owner's account made on a one-time page (same code as pnpm owner:create; 18/18 on a throwaway database, locally and through the tunnel; closed by itself, tunnel closed). After it: live-check 16/16, a11y:live 4/4, lighthouse:live passed. Waiting for: one real sign-in by the owner, which also proves the Turnstile key.

### 2026-12-24T14:08:28Z
The owner signed in on the live app from their phone, 2026-12-24 14:06Z (password-accepted, then succeeded with totp; 1 session in the database). That proves the live Turnstile key and secret with a real token; made-up tokens are refused (live-check). Not tried live: sending one real token twice, which Cloudflare's siteverify refuses by its own rules. In the log besides: 1 failed sign-in (live-check's made-up token) and 4 client.error.reported 'Turnstile: script blocked' at 14:05:15Z, all from a11y:live, which blocks that script in each of its 4 tests: expect 4 after every deploy. The temporary Cloudflare login is signed out and deleted, tunnel and page closed.

### 2026-12-24T14:08:28Z
Boxes, with evidence (CI on main for e2ec416: 14/14): e2e/auth.spec.ts 'password and code sign in', 'a wrong code is refused', 'nobody can sign up'; test/sign-in.test.ts 'five wrong passwords in a minute, then RATE_LIMITED', 'sign-up is closed: 403'; test/session.test.ts 'without a cookie: 401'; events asserted with expectLogged (foundation.sign-in.succeeded/failed/rate-limited, foundation.sign-up.refused); pnpm test:e2e and pnpm test:db (auth.test.ts, second-step.test.ts) in the e2e and db jobs. Next: DN-18 (passkey).

### 2026-12-24T14:08:28Z
phase: ship -> done
