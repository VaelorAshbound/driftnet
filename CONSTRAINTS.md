# Constraints

The enforced quality bar for Driftnet. Every rule below has a check that runs, and a
failing check **blocks** (owner's choice, 2026-12-12): the commit, the task hand-off or
the PR does not go through until it passes.

**Never weaken this file to make a change pass.** Tightening is always fine. Loosening a
number, removing a rule or adding an exception needs the owner's approval, recorded in
`wi log`, in a commit of its own. The floor guard blocks those changes otherwise; only
the owner sets `FLOOR_CHANGE_APPROVED=DN-<n>` to let an approved one through. In CI that
is the PR label `floor-change-approved/DN-<n>`, and it approves only the commit it was
added on: after any later push the owner reviews again, then removes and re-adds it.

## Where each check runs

| Stage | Command | Runs | Time budget |
|---|---|---|---|
| Commit | `pnpm check:fast` | pre-commit hook, every commit | under 10 s |
| Task end | `pnpm check:task` | before any task is handed back | under 90 s |
| CI | `pnpm check:full` | every PR and every push to main | under 10 min |

CI runs the parts of `check:full` as jobs side by side; the `constraints` check, which
a merge needs, passes only when every one of them did (`scripts/ci-jobs.test.ts` keeps
the two the same).

Measured times live in "Measured only": a measured value inside a rule row reads to
the floor guard as a changed threshold.

Why these budgets: a commit check that takes longer than about 10 s gets skipped; 90 s
keeps the test-first loop tight; 10 minutes is the owner's limit for CI and keeps free
Actions minutes for many runs a day.

## Floor

Never negotiable, no number to tune. `pnpm check:fast` enforces all of them.

- Types, lint and format: `vp check --deny-warnings` passes with zero errors and zero warnings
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
- Module boundaries: modules import each other only through `index.ts`,
  `contract.ts` or, in screens, `client.ts`, only in the direction `CAPABILITY-MAP.md` allows, with no cycles and no
  devDependencies in app code (`pnpm check:boundaries`, dependency-cruiser; the direction
  rules are generated from the map).

## Enforced numbers

| Rule | Bar | Why | Command | Runs at |
|---|---|---|---|---|
| Changed-line coverage | at least 90% of changed source lines | Every task is written test-first; 10% leaves room for config and defensive lines | `node scripts/changed-coverage.ts` (reads `coverage/lcov.info` from `vp test run --coverage`) | task, CI |
| Project line coverage | 100% | must not fall more than 0.5 points; a floor, not a goal: today's value, raised by hand when it rises | same script | task, CI |
| Mutation score, money-and-safety code | at least 70% | A weak test on the spend cap, idempotency, sending or money loses money or mails the wrong person; strict, but those files are small | `node scripts/mutation.ts` (Stryker on changed files under `CRITICAL` in `stryker.config.mjs`) | CI, when those files change |
| JS per route, gzip | at most 160 kB | Today 110.4 kB (React and Router); leaves room for Lighthouse Performance 95 on a phone | `vp build && size-limit` (`.size-limit.mjs`, routes from the build manifest) | CI |
| Dependency vulnerabilities | at most 0 rated high or critical (CVSS 7.0+); unscored ones block | High and critical are the exploitable ones; lower ratings in build tools are mostly noise | `scripts/security.sh` (osv-scanner on `pnpm-lock.yaml`, `scripts/quality-gate.ts osv`) | CI |
| Code-scan findings | at most 0 rated high or critical | Same reasoning. Registry rulesets (default, TypeScript, React) plus `.semgrep/driftnet.yml`: eval, child processes, raw HTML, `sql.raw`, `Math.random()`, all blocking, because the registry rules miss Hono and oRPC handlers. Workflows and the Dependabot config (all of `.github/`): zizmor, medium and above block (a public repo's CI is an attack surface) | `scripts/security.sh` (Semgrep with `scripts/quality-gate.ts semgrep`; zizmor offline through `scripts/zizmor.sh`); `scripts/zizmor.sh --online` as its own CI job, the only place third-party tooling gets the GitHub token | CI |
| PR size | warn at 300, fail at 1000 changed lines, lockfiles and database snapshots (`db/migrations/meta/*_snapshot.json`) not counted | Owner's numbers: a PR small enough to review on a phone. A tool writes both kinds of file, nobody reads them, and one snapshot holds the whole schema: over 1000 lines | `node scripts/pr-size.ts` | CI |
| Neon branches | at most 5 per Neon project, the default branch included | Owner's limit: keeps Neon Launch costs flat and stops stale preview branches piling up; CI checks for room before it creates a branch. The CI key reaches only `driftnet-ci`, so CI counts that project; production's branches change only through the owner-run `scripts/neon-setup.ts` | `node scripts/ci-neon-branch.ts create` (room for one more before it creates the run's branch, and a recount after, so two runs at once can't both pass); `node scripts/neon-branches.ts` counts any project by hand (`NEON_API_KEY`, `NEON_PROJECT_IDS`) | CI `db` job, every PR and push to main |
| Accessibility (axe) | at most 0 violations and 0 incomplete results, every screen, light and dark | From SPEC-foundation; "incomplete" usually hides contrast on glass surfaces. All of axe's non-experimental rules, best practices included; a test fails when a route has no axe screen | `playwright test e2e/a11y.spec.ts` (`@axe-core/playwright`, against the built Worker in workerd); `pnpm a11y:live` against app.runtimedrift.dev | CI; by hand after each deploy |
| Contrast as drawn, and axe on components | every text at least 4.5:1 (large text, icons, and the edges of fields, switches and segmented controls at least 3:1); at most 0 axe violations and 0 incomplete results; day and night, on glass and on solid | WCAG 2.2 AA. axe can't see the wallpaper through glass, so this reads the drawn pixels under each text and takes the worst one. It also reaches what no route shows yet: every component and state on `/dev/kit` | `pnpm test:browser` (Vitest browser mode in Chromium, `vitest.browser.config.ts`, measured by `test/browser/harness.ts`) | CI |
| Lighthouse, mobile | Performance at least 95, Accessibility at least 100, Best Practices at least 100 | From SPEC-foundation's success criteria; mobile because the app lives on the owner's phone. Lighthouse's default mobile profile, three runs, scored on the most representative one | `pnpm lighthouse` (Lighthouse CI, `lighthouserc.cjs`, against the built Worker in workerd; `scripts/lighthouse-preflight.ts` first refuses a busy port or a redirecting URL, so the wrong page can't be scored); `pnpm lighthouse:live` against app.runtimedrift.dev | CI; by hand after each deploy |

Coverage counts `src/**/*.{ts,tsx}` except tests, `routeTree.gen.ts`, `src/routes/**`,
`src/router.tsx` and `src/server.ts`: thin wiring that the Playwright suite covers
(DN-14). The list lives in `vite.config.ts` (`test.coverage`) and
`scripts/changed-coverage.ts`; keep them in step.

## Measured only

Not enforced; recorded so a change is noticed. Values from 2026-12-13, or the date in the row.

| Metric | Today | Notes |
|---|---|---|
| check:fast | 4 s | local |
| check:task | 6 s | local |
| Tests | 1186 in 78 files; 531 browser in 22 files; 289 e2e | 2026-12-23, in CI, PR #80: `vp test run`; `pnpm test:browser`; `playwright test` |
| Lighthouse, mobile | 100 / 100 / 100 (Performance / Accessibility / Best Practices), 19 s for three runs | local build; live before the favicon: 100 / 100 / 96. SEO 54 by design (noindex), not gated |
| CI run | 3 min 17 s | 2026-12-24, PR #122 (DN-48), the middle of three runs; 3 min 45 s to 4 min 3 s before it, with e2e in two parts. The longest: e2e 2 (3 min 10 s), browser 2 (2 min 36 s, one file is 1 min 53 s of it). The mutation test (5 parts) only has work when a file it guards changes; in 3 parts, `auth.ts` alone took 7 min 43 s and once more than 10 min (DN-19), so that file was split too. When one grows past 5 min, add a shard to its matrix |
| Client JS, entry chunk | 347 kB raw, 111.1 kB gzip | one route so far |
| Dependency findings below high | 3 | All in dev tools, none shipped: esbuild 0.18.20 (CVSS 5.3, dev server) through drizzle-kit in Void; minimatch 10.2.6 (5.4, 6.9) through Stryker. They leave when those tools update. qs is overridden to 6.16.3 (`pnpm-workspace.yaml`) |
| Semgrep findings | 0 | |
| Mutation score, sample | 100% on `src/server/api.ts` | no money-and-safety code exists yet |

## Exceptions

An exception lets one rule through for one path until a date. Each needs the owner's
approval in `wi log`. Format: `| W<n> | <floor-guard rule> | <path glob> | why | owner | YYYY-MM-DD |`.
The floor guard ignores a row whose date has passed.

| ID | Rule | Scope | Why | Owner | Expires |
|---|---|---|---|---|---|
| W2 | assertion-removed | e2e/built-worker.spec.ts | DN-32: `/dev/device` now runs in production (owner's choice, to measure the installed app), so DN-7's test that the page isn't in the build goes; `e2e/device-page.spec.ts` checks the page sends nothing. Owner approved 2026-12-14. | owner | 2026-12-31 |
| W3 | assertion-removed | test/browser/kit.browser.test.tsx | DN-13 T9: the kit's theme picker went from a select to a SegmentedControl (radios), so three assertions on the select's value now check which radio is chosen; nothing is checked less. Owner approved 2026-12-19. | owner | 2026-12-31 |
| W4 | assertion-removed | src/modules/foundation/ui/{not-found,route-error}.test.tsx | DN-14: the shell's designed 404 and error screens replace the placeholders, whose tests pin bare tags (`<main>`, `<h1>Page not found</h1>`, the reload link), so three or four assertions change; each gets an equal check of the new screen. Owner approved 2026-12-22. | owner | 2027-01-31 |
| W5 | assertion-removed | {scripts/live-check,src/modules/foundation/personal-data}.test.ts | DN-47: two checks get stricter, so one line in each test changes. The live check makes 12 checks instead of 11, and the privacy list is compared with our real tables instead of with none. Owner approved 2026-12-24. | owner | 2026-12-31 |
| W6 | assertion-removed | scripts/ci-jobs.test.ts | DN-48: the mutation test gets a job of its own, in three parts, because the sign-in code has 316 mutants and one job was cut off at 10 minutes. Two counts in the test that guards CI go up: `check:full` has five parts instead of four, and `mutation` joins the jobs that run in parts. The files, the 70% and the 10 minutes stay. Owner approved 2026-12-24. | owner | 2027-01-31 |
| W7 | assertion-removed | src/components/shell/follow-scroll.test.ts | DN-14: near the top of a page the top bar scrolls away with the page and no longer slides back over it (the owner's find on Identity). Two tests pinned the opposite; new ones pin the new rule. Owner approved 2026-12-25. | owner | 2027-01-31 |
| W8 | assertion-removed | {test/worker-config.test,e2e/built-worker.spec}.ts | DN-53: the Worker runs beside the database (`aws:us-east-1`) instead of Smart Placement, which never got enough traffic to work. One line in each test names the new place; nothing is checked less. Owner approved 2026-12-25. | owner | 2027-01-31 |
| W9 | assertion-removed | src/components/ui/{toast.test,toast.browser.test}.tsx | DN-55: the toasts' region is called "Messages" instead of "Notifications", which is also a screen's name. One line in each test names it; nothing is checked less. Owner approved 2026-12-25. | owner | 2027-01-31 |
| W10 | assertion-removed | scripts/lib/service-worker.test.ts | DN-43: the app stores only the icons it shows itself (a notification's two), 410 kB less at every update. The test that lists the stored files names those two instead of any icon, and three that must stay out. Owner approved 2026-12-25. | owner | 2027-01-31 |
| W11 | assertion-removed | e2e/more.spec.ts | DN-40: going back puts the focus on the link to the page just left, instead of on the screen's name, so the next Tab goes on from there. Two lines after "Back to More" name the link; nothing is checked less. Owner approved 2026-12-25. | owner | 2027-01-31 |
| W12 | assertion-removed | e2e/slide.spec.ts | DN-40, the same as W11 in the test of the slide: after going back from Jobs to More the focus is on the link to Jobs. One line; nothing is checked less. Owner approved 2026-12-25. | owner | 2027-01-31 |
| W13 | assertion-removed | e2e/csp.spec.ts | DN-31: the page policies end in `report-to csp`, so the two lines that compare a page's whole policy expect that too. Nothing is allowed that wasn't; nothing is checked less. Owner approved 2026-12-25. | owner | 2027-01-31 |
| W14 | assertion-removed | src/server/jobs.test.ts | DN-80: leads are forgotten every night, so the hourly look in this test starts two jobs instead of one. The count says 2, and the line that reads the clean-up's run back asks for it by its id, as there are two now. A new test runs both. Nothing is checked less. Owner approved 2026-12-25. | owner | 2027-01-31 |
| W15 | assertion-removed | src/modules/leads/forget/job.test.ts | DN-94: a new lead goes after 60 days instead of 90 (the owner's choice), so the three lines that name day 90 name day 60. New tests check the 30 days after a dismissal; nothing is checked less. Two expected dates in `list/list.test.ts` and `lead/lead.test.ts` move with it. Owner approved 2026-12-26. | owner | 2027-01-31 |

## Tools and versions

Dev dependencies (pinned in the catalog): dependency-cruiser, `@vitest/coverage-v8`,
size-limit with `@size-limit/file`, Stryker with its Vitest runner,
`@axe-core/playwright`, and Lighthouse CI (`@lhci/cli`, which brings Lighthouse
13.8.0 and runs the Chromium that `playwright install chromium` puts on the machine).
dependency-cruiser and Stryker get their own TypeScript 6.0.3 through
`packageExtensions`: they use the TypeScript API, which 7.0 doesn't have yet.

Installed on the machine and in CI (checksums verified at install): gitleaks 8.30.1,
osv-scanner 2.7.1, Semgrep 1.189.0 (`uv tool install`); zizmor 1.33.1 runs through `uvx`.
CI pins every action to a commit SHA and every scanner binary to its SHA-256
(`.github/workflows/ci.yml`, `.github/actions/setup/action.yml`).
