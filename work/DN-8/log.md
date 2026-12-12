### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T12:54:24Z
Repo is PUBLIC (owner choice). CI: pull_request only (never pull_request_target), fork PR workflows need approval, no secrets to forks, Neon CI project separate and empty, privacy-scan tree step cannot run in CI (no private/), so it runs locally in hooks.

### 2026-12-12T13:25:04Z
From DN-29: CI job runs pnpm check:full with fetch-depth 0, installs gitleaks 8.30.1 and osv-scanner 2.7.1 from GitHub releases with checksum check and semgrep 1.189.0 via uv/pipx; pass --base origin/$GITHUB_BASE_REF to pr-size, floor-guard, changed-coverage and mutation (stacked PRs have non-main bases); pr-size warnings print as ::warning:: annotations. Owner-approved CONSTRAINTS.md loosening: a PR label set only by the owner maps to FLOOR_CHANGE_APPROVED=DN-<n>. Budget: under 10 minutes total (owner).

### 2026-12-12T13:37:57Z
phase: backlog -> build

### 2026-12-12T13:40:28Z
Local part done: bb47c68 (CONSTRAINTS_BASE base ref, tests first: RED 1 failing then 66 passing) and 6fb8c1e (.github/workflows/ci.yml + zizmor in security.sh). actionlint 1.7.12 and zizmor 1.33.1 clean on ci.yml; zizmor planted pull_request_target workflow exit 14 (blocks), clean 0. Actions pinned: checkout v7.0.1 3d3c42e, setup-vp v1.22.1 12ac388, setup-uv v10.4.2 36300ba. Waiting on owner approval to create the GitHub repo and push; then: Actions settings (fork approval, read-only default token), ruleset requiring 'constraints' on main, planted-violation draft PRs, timing.

### 2026-12-12T13:47:26Z
Pushed (owner approved 'Main + 1 PR'): repo VaelorAshbound/driftnet public, main = 00ac154 (DN-4 + DN-29). Settings: default workflow token read-only, workflows can't approve PRs, allowed actions = GitHub-owned + setup-vp + setup-uv, fork PRs need approval, secret scanning + push protection, vulnerability alerts + Dependabot security fixes, no merge commits, wiki off. Ruleset 29364419 on main: PR required, check 'constraints' required, no deletion or force-push. PR 1 first run: success, about 1 min total, check:full 16 s; log shows every check ran. Added .github/dependabot.yml (95e4ad0, per ci-cd-and-automation skill): npm and actions weekly, cooldowns, grouped. Planted-violation proof via API-created draft PRs (no local hook bypass): #2 ts-ignore -> floor-guard silenced-checker; #3 test.skip -> lint no-disabled-tests; #4 90%->80% in CONSTRAINTS.md -> floor-guard threshold-loosened; #5 40-char generic key -> gitleaks history 'leaks found: 1', key appears 0 times in the run log; #6 leads -> outreach import -> module-direction-leads. Clean PR #1 passes. All proof PRs closed, branches deleted (their pull refs keep the fake key, which is random and harmless). Skill items not applicable: required reviews (solo owner can't approve own PRs); rollback belongs to DN-6. Scanner pins in ci.yml are outside Dependabot: bump by hand.

### 2026-12-12T13:51:46Z
PR 1 rebase-merged by owner's instruction at 2026-12-12T13:51Z (main b9cd59a). DN-8 done.

### 2026-12-12T13:51:46Z
phase: build -> done
