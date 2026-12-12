### 2026-12-12T12:57:14Z
Created.

### 2026-12-12T13:04:57Z
phase: backlog -> build

### 2026-12-12T13:06:01Z
Context half done: AGENTS.md (canonical, tool-agnostic) + CLAUDE.md (@AGENTS.md + Claude specifics). Verified with a no-context agent: it found DN-29 as the next task, its owner steps and the verify commands. Gaps it hit, now fixed: constraints command name, stale plan Status line, wi list shows open items only. Next: constraints half (/agent-skills:constraints with the owner).

### 2026-12-12T13:25:04Z
Constraints half built, owner answers 2026-12-12: all six dimensions; block on failure; Q3 numbers as proposed; CI under 10 min; PR size warn 300 / fail 1000, lockfiles excluded. Commits: 5ecd4e5 (floor, boundaries, check:fast; branch feat/dn-29-constraints-floor, 823 lines) and 8aa7199 (coverage, security, size, mutation, PR size; branch feat/dn-29-constraints-gates, 795 lines), split to obey our own 1000-line PR rule. Timings: check:fast 3.5 s, check:task 4.8 s, check:full about 15 s locally. Planted-violation proofs (planted -> exit, clean -> exit): vp check type error 1/0; floor guard ts-ignore 1 and test.skip 1 / clean 0; boundaries leads->outreach internal 2 (module-direction-leads, no-module-internals)/0; gitleaks staged ghp_ token 1/0; changed coverage untested helper 1 (80%)/0 with test; size-limit +250 kB 1 (520 kB)/0; osv gate CVSS 9.8 fixture 1, empty report 2; Semgrep plant (eval, child_process, Math.random, dangerouslySetInnerHTML) 1 with 4 blocking/0; Stryker on a weak ai-spend test 1 (9.09%)/0 (100%). Decisions: TS 7 lacks the JS API dependency-cruiser and Stryker need, so each gets typescript 6.0.3 via packageExtensions; registry Semgrep rulesets found nothing in Express-free code, so project rules in .semgrep/driftnet.yml block the risks this app has; routes/router/server.ts are outside unit coverage (Playwright, DN-14). Open: owner review of CONSTRAINTS.md (checkpoint), then mark done.

### 2026-12-12T13:29:35Z
Owner additions 2026-12-12: (1) CONSTRAINTS.md rule 'Neon branches: at most 5 per Neon project, default included', check scripts/neon-branches.ts (cursor pages, Zod-parsed, fails closed with exit 2), switched on in DN-5. Proof against a local API stub: 6 branches exit 1, 5 exit 0, 5 with --room 1 exit 1; no key exit 2. (2) The always-on agent-skills block from ~/Projects/CLAUDE.md copied into CLAUDE.md. Branch feat/dn-29-neon-cap, 159 lines.

### 2026-12-12T13:37:38Z
Owner approved CONSTRAINTS.md on 2026-12-12 (checkpoint). Acceptance met: CLAUDE.md and AGENTS.md point at CONSTRAINTS.md; every number has a reason; each check failed on a planted violation and passed on a clean control (see entries above); check:fast 3.5 s (under 5 s), check:task 4.8 s (under 90 s). Commits 5a50ee8, 5ecd4e5, 8aa7199, 920aaf9 on stacked branches, not pushed. Next: DN-8 (CI).

### 2026-12-12T13:37:38Z
phase: build -> done

### 2026-12-12T14:15:19Z
Owner approved on 2026-12-12 ('Yes move today'): move the 'Today' column out of the stage table into 'Measured only', because a measured value in a rule row trips the floor guard. Committed with FLOOR_CHANGE_APPROVED=DN-29; the PR carries label floor-change-approved/DN-29.

### 2026-12-12T14:33:58Z
Owner approved 2026-12-12 (AskUserQuestion during DN-20): (1) floor guard skips the 'Measured only' section of CONSTRAINTS.md, rule rows stay protected; (2) every lint warning fails vp check. Owner said not to push DN-20 yet.

### 2026-12-12T15:02:36Z
Security review 2026-12-12 (security-auditor agent). Guard fixes on chore/guard-measured-and-lint-warnings, commit 276d396: diff with --text --no-ext-diff --no-textconv --no-renames; flag binary diffs of code/CONSTRAINTS.md, any .gitattributes change, any heading change in CONSTRAINTS.md; rules matched within their section; duplicate rule in a section flagged. Live replay of .gitattributes and heading-demotion attacks now block. check:full exit 0 (80 tests). Open for owner: H3 approval label not bound to commit/actor (CODEOWNERS + label removal on push).

### 2026-12-12T15:04:27Z
Owner 2026-12-12: H3 yes (bind the floor-change approval to a reviewed commit), M1 keep traces at 1.0, L2 yes (WAF rate-limit rule on /api/client-errors in DN-6).

### 2026-12-12T15:05:59Z
H3 done: commit 5db9a97 on chore/guard-measured-and-lint-warnings. Approval label counts only in the 'labeled' run (scripts/lib/approval.ts, 5 tests); CONSTRAINTS.md line 10 documents re-adding after a push. CODEOWNERS dropped: owner can't approve own PRs and agent uses owner's login. check:full exit 0 (85 tests), actionlint + zizmor clean.

### 2026-12-12T15:08:59Z
Found 2026-12-12: CI on push to main after PR 8 (4a3df1f, run 48984522842) failed: floor-guard 3 violations, because the approval label lives on the PR and the push run can't see it. Not caught at the time. Main recovers on the next merge (diff vs 4a3df1f is clean). Follow-up: push runs should honour the merged PR's approval (look up the PR for the commit, needs pull-requests: read), so an approved change doesn't leave main red.

### 2026-12-12T15:18:22Z
Merged PR #9 as 09fa340 on 2026-12-12; main CI green afterwards. Still open: push-run approval follow-up (above); update Measured only values (217 unit + 2 e2e in 19 files, client JS 110.9 kB).

### 2026-12-12T15:22:52Z
Follow-ups done on fix/dn-29-follow-ups (not pushed): a30f895 1342df2 - push runs on main take the merged PR's approval (approvalFromMergedPulls, 4 tests; real lookup 4a3df1f -> DN-29, 79a8e8c -> none; replayed failed main run clean with DN-29); Measured only values updated (guard clean without approval). check:full exit 0, 221 tests.

### 2026-12-12T15:29:18Z
Dependabot fix on PR #13 (owner: 'fix dependabot'): 8fb1fb6 ignore @types/node majors (runs Node 24); closed #7 (@types/node 26) with a comment. Also found zizmor only scanned .github/workflows, missing dependabot.yml's 3-day cooldown (medium, pre-existing): scan now covers .github, npm cooldown 7 days. Proven: 3 days -> security.sh exit 1, 7 -> exit 0. check:full exit 0; CI green on #13. Not merged.

### 2026-12-12T15:32:39Z
Review of PR #13 (2026-12-12): no critical/required. Optional: allow squash-only merges on main (rebase merge unverified for merge_commit_sha lookup; owner setting); test approval.ts CLI with scripts/ in coverage. Nits: CONSTRAINTS.md:58 'Today 110.4 kB' stale in a rule row (needs approval to remove); PR body updated.

### 2026-12-12T15:39:32Z
Merged PR #13 as 7910315 on 2026-12-12; main CI green (approval step ran on push). Owner set squash-only merges (verified via API). Open Dependabot alerts: 5, all medium, dev-only, transitive: qs x2 (Stryker; fix 6.16.1, minor: a pnpm override could close them), minimatch x2 (Stryker; fix 11.x, major), esbuild (drizzle-kit via Void; fix 0.25, major). Same set CONSTRAINTS.md Measured only lists.

### 2026-12-12T15:41:43Z
qs fix on fix/qs-override (not pushed): typed-rest-client>qs override to 6.16.3; osv 7 -> 3 findings; Stryker sample runs (api.ts 93.33%, was 100%: a survivor in api.ts, unrelated to qs, worth a look); check:full exit 0.
