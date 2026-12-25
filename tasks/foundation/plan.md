# Implementation Plan: foundation (module 1 of 14)

Source spec: [SPEC-foundation.md](../../SPEC-foundation.md) (approved 2026-12-12)
Work item: DN-3 · Tasks tracked in `wi` as children of DN-3 (DN-4 … DN-29). This file is
the ordered index; each item holds its acceptance criteria, verification and files.
F-numbers are stable labels, not the order; the order is this list.

Status: finished and accepted by the owner, 2026-12-25; each item's own boxes are in `work/`, not
ticked here again. Approved by the owner, 2026-12-12 (revision: phase-0 order, constraints, observability, instrumentation)

## Overview

Build the shell every other module stands on: a deployed, installable PWA at
app.runtimedrift.dev with passkey + TOTP sign-in, an Apple-grade design system approved
through prototypes, the shared contracts (C0–C5), jobs, settings, push, AI spend control
and offline reading. Done when all 12 spec success criteria hold in production and the
owner signs off on the Xiaomi 17 Ultra.

## Architecture Decisions

- **Deploy on day one (F3).** Passkeys, push and install only work on a real HTTPS origin
  and a real phone; finding a hosting problem in week 3 is expensive.
- **Risky unknowns are spikes with ADRs, early (F6 push, F7 service worker).** Both
  depend on how Workers, Vite+ and Start fit together; each gets a short proof on the
  phone before any feature relies on it.
- **Measure the phone before designing (F4 → F8).** The Xiaomi's real viewport, DPR,
  refresh rate and insets become the design target and a Playwright device profile.
- **Prototype gate before UI code (F8, F9 → F10).** No screen is built until the owner
  approved its prototype.
- **Quality bar before code (F1b, F5).** Right after the scaffold: project context
  (CLAUDE.md, AGENTS.md) and CONSTRAINTS.md, then CI enforcing them on every PR.
- **Observability before features (F17).** Logger, request IDs, tracing and redaction
  exist before the first production feature, so every later task can be instrumented.
- **Contracts before features (F12, F13).** Error codes, ids, pages and idempotency exist
  before the first procedure that uses them. Module boundaries are enforced by
  dependency-cruiser from F1b.
- **Design track and platform track run in parallel** after F3/F12 (see below).

## Task List

### Phase 0: Ground, quality bar, observability, risks
1. - [ ] DN-4 · F1 Scaffold: Start + Void framework mode + Vite+ + React Compiler (M)
2. - [ ] DN-29 · F1b **Checkpoint 0:** project context (CLAUDE.md, AGENTS.md) and
        CONSTRAINTS.md via `/agent-skills:constraints` (M) ← F1 · owner answers ≤ 4
        questions and reviews CONSTRAINTS.md
3. - [ ] DN-8 · F5 CI on every PR: constraints, tests, build (M) ← F1b
4. - [ ] DN-20 · F17 Observability: logger, request IDs, tracing, redaction, client
        errors (M) ← F5
5. - [ ] DN-5 · F2 Database: Neon us-east-1, limited role, Hyperdrive, CI DB job (M) ← F17
6. - [ ] DN-6 · F3 First deploy to app.runtimedrift.dev, hardened entry, logs and traces
        live, axe/Lighthouse constraints on (M) ← F2
7. - [ ] DN-7 · F4 Measure the Xiaomi on a diagnostics page (S) ← F3
8. - [ ] DN-9 · F6 Spike + ADR: web push to the Xiaomi (S) ← F3
9. - [ ] DN-10 · F7 Spike + ADR: service worker and install (S) ← F3

### Checkpoint A: ground (owner review)
- [ ] CONSTRAINTS.md approved; every PR runs it in CI
- [ ] Live placeholder on app.runtimedrift.dev; Void internal routes closed; its requests
      visible in Workers Observability with request IDs and traces
- [ ] Phone measured; a real push arrived; the app installs; two ADRs written

### Phase 1: Design (prototype gate)
- [ ] DN-11 · F8 Prototype the visual direction (M) ← F4
- [ ] DN-12 · F9 Prototype the shell and foundation screens (M) ← F8
- [ ] DN-13 · F10 Design system in code, /dev/kit, axe both themes (M) ← F9, F1
- [ ] DN-14 · F11 App shell: tab bar, rail, routes, designed states (M) ← F10

### Phase 2: Contracts and sign-in (parallel with Phase 1 until F14)
- [ ] DN-15 · F12 Shared contracts C0 (M) ← F1, F17
- [ ] DN-16 · F13 Idempotency keys (S) ← F12, F2
- [ ] DN-17 · F14 Password + TOTP, sign-up closed, Turnstile, rate limit (M) ← F11, F12
- [ ] DN-18 · F15 Passkey sign-in (S) ← F14
- [ ] DN-19 · F16 Account mail and sessions, procedure-kind test (M) ← F14

### Checkpoint B: signed-in shell (owner review)
- [ ] Owner signs in with fingerprint on the phone into the approved shell
- [ ] dependency-cruiser, procedure-kind and idempotency checks green; axe clean

### Phase 3: Platform services
- [ ] DN-21 · F18 Jobs runtime C3 + jobs screen (M) ← F13, F17 (observability)
- [ ] DN-22 · F19 Settings C2 + legal identity + screens (M) ← F12, F11
- [ ] DN-23 · F20 Push C5 + preferences (M) ← F6, F18, F19
- [ ] DN-24 · F21 AI and spend control C4 (M) ← F13, F18, F19
- [ ] DN-25 · F22 Costs screen (S) ← F21, F11
- [ ] DN-26 · F23 Offline reading (M) ← F7, F11, F19

### Checkpoint C: foundation complete
- [ ] DN-27 · F24 Acceptance pass: all 12 success criteria with evidence; owner device
      sign-off (S)

## Instrumentation rule

Every production feature task has an `Instrumentation:` acceptance criterion naming the
events it emits (`module.thing.outcome`, with `requestId`, `runId` for jobs, never personal
data), asserted with `expectLogged()` from F17. That covers DN-5, DN-6, DN-14, DN-15,
DN-16, DN-17, DN-18, DN-19, DN-21, DN-22, DN-23, DN-24, DN-25, DN-26. Exempt: prototypes
and the design kit (DN-11, DN-12, DN-13), the dev-only device page (DN-7), spikes (DN-9,
DN-10), and the setup tasks that build the instrumentation itself (DN-4, DN-29, DN-8,
DN-20). F24 (DN-27) checks every named event in Workers Observability from a real run.

## Parallel tracks

After F3 and F12 two tracks can run in separate sessions/worktrees:

- **Design track:** F4 → F8 → F9 → F10 → F11 (needs the owner for prototype reviews)
- **Platform track:** F12 → F13 → F18, plus F6, F7

They join at F14 (sign-in needs the shell and the contracts). Migrations stay sequential:
one migration-adding task merges at a time.

## Estimate

6 small (≈1–2 h of agent work each) + 19 medium (≈3–5 h each) ≈ 85–105 hours of build
work, plus owner reviews (Checkpoints A, B, C and the prototype sessions, ≈ 4–6 h of your
time, plus the CONSTRAINTS.md interview and review, ≈ 30 min). At your 30–40 h/week,
expect **about 2.5–3 weeks** for foundation.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Web Push on Workers needs WebCrypto-only crypto; Node libraries won't run | High | F6 spike on the real phone before F20 |
| Service worker tooling may not fit Vite+/Start/Void | High | F7 spike + ADR; hand-written SW as fallback |
| `/prototype` can only be run by the owner | Low | F8/F9 pause with a ready brief; owner runs it |
| Liquid-glass surfaces fail contrast checks (axe `incomplete`) | Med | Text only on solid surfaces; tokens list contrast pairs (F8) |
| Void framework-mode traps (queues, crons, internal routes, prerender) | Med | Gotchas applied in F1/F3/F18 from the start |
| Neon round trips from the owner's machine to us-east-1 make local DB tests slow | Med | Full DB suite in CI (F5); locally only changed files |
| Neon compute never sleeps (frequent jobs) and burns budget | Med | No schedule under 15 min; checked in F24 |
| A login or account step needs the owner (Cloudflare, Neon, GitHub, Resend, Turnstile, OpenRouter) | Low | Listed below; done in one sitting before F1 |

## Owner answers (2026-12-12)

- **`/prototype`** is the emil design skill and only the owner can invoke it. At F8 and F9
  I stop and ask the owner to run it, with the exact brief to pass.
- **Cloudflare:** logged in. **Neon:** create `driftnet` in us-east-1 via MCP (yes).
  **Resend:** runtimedrift.dev is verified.
- **Turnstile:** I create the widget through the Cloudflare API at F14 (no owner step).
- **OpenRouter:** owner creates the key with a hard credit limit before F21 (not needed
  earlier).
- **AI-slop detector:** Impeccable's detector, https://impeccable.style/docs/detector/ —
  docs checked before use in F9.
- **GitHub repo visibility:** public (owner). Sensitive material stays in `private/` (git-ignored), guarded by `scripts/privacy-scan.sh` in pre-commit and pre-push hooks.

## Open Questions (owner)

None.
