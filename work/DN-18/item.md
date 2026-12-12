---
id: DN-18
title: "F15: Passkey sign-in on phone and desktop"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: S

## Description
@better-auth/passkey with rpID app.runtimedrift.dev, register from settings after a password+TOTP sign-in, passkey-first sign-in with autofill. Check the plugin docs for the current API first.

## Acceptance criteria
- [ ] E2E with a virtual WebAuthn authenticator: register, sign out, sign in with passkey
- [ ] Owner signs in with fingerprint on the Xiaomi and on desktop
- [ ] Instrumentation: `auth.passkey.registered` and passkey sign-in outcomes with reason codes (asserted with `expectLogged`)

## Verification
- [ ] pnpm test:e2e passkey
- [ ] owner device check

## Dependencies
DN-17

## Files likely touched
- `src/modules/foundation/auth/passkey.ts`
- `src/routes/_app/settings/security.tsx`
- `e2e/passkey.spec.ts`
