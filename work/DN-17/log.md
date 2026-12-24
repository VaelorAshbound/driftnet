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
