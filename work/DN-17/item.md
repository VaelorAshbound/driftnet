---
id: DN-17
title: "F14: Owner sign-in: password + required TOTP, sign-up closed, Turnstile, rate limit"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Better Auth (better-auth/minimal + Drizzle adapter, plural tables, uuid ids from the DB), owner:create one-time command (run by the owner in a normal terminal), email+password with two-factor required, sign-up answering 403, Turnstile on sign-in, DB-stored rate limiter, last-login-method, onAPIError routed to our logger. Sign-in screen from the prototype, hydration-safe (method=post, button disabled until hydrated).

## Acceptance criteria
- [ ] E2E: sign in with password + TOTP; wrong TOTP refused; sign-up 403
- [ ] Rate limit test: repeated failures answer RATE_LIMITED
- [ ] Session checked on the server (direct API call without cookie → 401)
- [ ] Instrumentation: `auth.sign_in.succeeded` / `auth.sign_in.failed` (reason, method), `auth.rate_limited`, `auth.sign_up.refused`; no email or IP in logs (asserted with `expectLogged`)

## Verification
- [ ] pnpm test:e2e auth
- [ ] pnpm test:db auth

## Dependencies
DN-14, DN-15

## Files likely touched
- `src/modules/foundation/auth/*.ts`
- `src/routes/sign-in.tsx`
- `scripts/owner-create.ts`
- `e2e/auth.spec.ts`
