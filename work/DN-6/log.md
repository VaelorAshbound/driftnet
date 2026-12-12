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
