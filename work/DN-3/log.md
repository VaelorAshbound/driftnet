### 2026-12-12T12:44:07Z
Created.

### 2026-12-12T12:46:30Z
phase: backlog -> plan

### 2026-12-12T12:46:30Z
Plan drafted: tasks/foundation/plan.md, 24 tasks DN-4..DN-27 (7 S, 17 M), 3 checkpoints, design + platform tracks in parallel, est. 2-3 weeks. Waiting for owner approval + account setup answers.

### 2026-12-12T12:54:24Z
phase: plan -> build

### 2026-12-12T12:54:24Z
Plan approved by owner 2026-12-12. Repo public; sensitive docs local in private/.

### 2026-12-12T12:57:56Z
Owner revision before approval: phase 0 reordered to scaffold → checkpoint 0 (context + CONSTRAINTS.md, new DN-29) → CI enforcing constraints on every PR (DN-8, Neon DB job moved to DN-5) → observability (DN-20 expanded: logger, request IDs, tracing, client errors) → DB → deploy. Boundary test moved from DN-15 to dependency-cruiser (DN-29). Instrumentation criterion added to 14 production feature tasks. Spec §7 and C0 updated additively.

### 2026-12-12T13:05:57Z
Owner approved the revised plan 2026-12-12 ("approved /agent-skills:build"); building from DN-4.

### 2026-12-24T17:26:33Z
Owner's decisions for the night of 2026-12-24: merge without them when every check is green, a separate reviewer approved and its findings are fixed; deploy waits for the morning; go on past Checkpoint B (DN-39, DN-19, DN-21, DN-22); one sign-in lasts 30 days at most, however often it is renewed.

### 2026-12-25T04:15:59Z
Pre-deploy check of DN-18..DN-22: GO, with conditions: deploy the audited code; RESEND_API_KEY and MAIL_FROM set or mails accepted as off; the owner has password, authenticator and backup codes at hand. Way back: the version before sign-in (docs/runbooks/roll-back.md). Left open from the audit: the hourly notice key ignores the recipient (L2); a reset's answer time may reveal the address (L3); check after a build that .void/handlers/out holds one file (I1); watch foundation.db.failed (I2); look at the two mail pages by hand after the deploy (I3); /__void/ready comes without our headers (I4).

### 2026-12-25T04:39:45Z
2026-12-25: owner said yes to the deploy and approved the Cloudflare login. Production: 4 migrations run (8 rows, 1 user, 1 authenticator kept), b74610a deployed 04:38Z, 1 cron, 1 queue. live-check all passed, a11y:live 4/4, lighthouse:live 100/100/100 three times (LCP 1.1-1.3 s). Temporary login signed out. Open: hourly job after 05:07Z, owner's sign-in, Resend key. Owner also said yes to not counting database snapshot files in the PR size (only those files).

### 2026-12-25T04:47:54Z
2026-12-25: the owner's yes to merging on my own was for the night only and is over: 'Ask me each time', for every merge and every deploy.

### 2026-12-25T21:04:44Z
Finished: every item of the plan is done, and the owner accepted the module on 2026-12-25. The next module (leads) waits for the owner.

### 2026-12-25T21:04:44Z
phase: build -> done
