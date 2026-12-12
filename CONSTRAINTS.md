# Constraints

The enforced quality bar for Driftnet. Every rule below has a check that runs, and a
failing check **blocks** (owner's choice, 2026-12-12): the commit, the task hand-off or
the PR does not go through until it passes.

**Never weaken this file to make a change pass.** Tightening is always fine. Loosening a
number, removing a rule or adding an exception needs the owner's approval, recorded in
`wi log`, in a commit of its own. The floor guard blocks those changes otherwise; only
the owner sets `FLOOR_CHANGE_APPROVED=DN-<n>` to let an approved one through.

## Where each check runs

| Stage | Command | Runs | Time budget | Today |
|---|---|---|---|---|
| Commit | `pnpm check:fast` | pre-commit hook, every commit | under 10 s | 3.5 s |
| Task end | `pnpm check:task` | before any task is handed back | under 90 s | 4 s |
| CI | `pnpm check:full` | every PR (from DN-8) | under 10 min | 6 s locally |

Why these budgets: a commit check that takes longer than about 10 s gets skipped; 90 s
keeps the test-first loop tight; 10 minutes is the owner's limit for CI and keeps free
Actions minutes for many runs a day.

## Floor

Never negotiable, no number to tune. `pnpm check:fast` enforces all of them.

- Types, lint and format: `vp check` passes with zero errors and zero warnings
  (Oxlint type-aware, type check, oxc formatter).
- No silenced checkers: no new `@ts-ignore`, `@ts-nocheck`, `@ts-expect-error`,
  `oxlint-disable`, `eslint-disable`, `v8 ignore`, `istanbul ignore`, `nosemgrep`,
  `gitleaks:allow` or `Stryker disable`. Floor guard (`node scripts/floor-guard.ts`).
- No easier tests: no `.skip`, `.only`, `.todo`, `xit`; no deleted test file; no
  assertion removed from a test that stays. Floor guard.
- No unfinished work: no `TODO`, `FIXME`, "not implemented" throws or empty `catch` in
  code. Floor guard. Open work goes into `wi`, not into comments.
- No secrets: gitleaks finds nothing in staged or unstaged changes
  (`pnpm check:secrets`, always `--redact`), and nothing in history (CI).
- Privacy: nothing from `private/denylist.txt` in staged files or pushed commits
  (`scripts/privacy-scan.sh`, pre-commit and pre-push hooks).
- Module boundaries: modules import each other only through `index.ts` or
  `contract.ts`, only in the direction `CAPABILITY-MAP.md` allows, with no cycles and no
  devDependencies in app code (`pnpm check:boundaries`, dependency-cruiser; the direction
  rules are generated from the map).

## Switched on in DN-6

These need a live URL, and there is none until the first deploy. They are written down
now so DN-6 turns them on as they are; until then they are **not enforced**.

| Rule | Bar | Why | Command | Runs at |
|---|---|---|---|---|
| Accessibility (axe) | at most 0 violations and 0 incomplete results, every screen, light and dark | From SPEC-foundation; "incomplete" usually hides contrast on glass surfaces | `@axe-core/playwright` in the e2e suite | CI, from DN-6 |
| Lighthouse, mobile | Performance at least 95, Accessibility at least 100, Best Practices at least 100 | From SPEC-foundation's success criteria; mobile because the app lives on the owner's phone | Lighthouse CI on the preview URL | CI, from DN-6 |

## Exceptions

An exception lets one rule through for one path until a date. Each needs the owner's
approval in `wi log`. Format: `| W<n> | <floor-guard rule> | <path glob> | why | owner | YYYY-MM-DD |`.
The floor guard ignores a row whose date has passed.

| ID | Rule | Scope | Why | Owner | Expires |
|---|---|---|---|---|---|

None yet.

## Tools and versions

dependency-cruiser (pinned in the catalog) gets its own TypeScript 6.0.3 through
`packageExtensions`: it reads imports with the TypeScript API, which 7.0 doesn't have
yet. gitleaks 8.30.1 is installed on the machine (checksum verified at install).
