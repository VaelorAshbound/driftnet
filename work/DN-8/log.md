### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T12:54:24Z
Repo is PUBLIC (owner choice). CI: pull_request only (never pull_request_target), fork PR workflows need approval, no secrets to forks, Neon CI project separate and empty, privacy-scan tree step cannot run in CI (no private/), so it runs locally in hooks.

### 2026-12-12T13:25:04Z
From DN-29: CI job runs pnpm check:full with fetch-depth 0, installs gitleaks 8.30.1 and osv-scanner 2.7.1 from GitHub releases with checksum check and semgrep 1.189.0 via uv/pipx; pass --base origin/$GITHUB_BASE_REF to pr-size, floor-guard, changed-coverage and mutation (stacked PRs have non-main bases); pr-size warnings print as ::warning:: annotations. Owner-approved CONSTRAINTS.md loosening: a PR label set only by the owner maps to FLOOR_CHANGE_APPROVED=DN-<n>. Budget: under 10 minutes total (owner).
