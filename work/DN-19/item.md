---
id: DN-19
title: "F16: Account mail and sessions: verify, reset, change email/password, devices (C1)"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Resend for app mail (react-email, inline styles), email verification, password reset, change password, change email (current address first), ownerProcedure/publicProcedure/ownerMiddleware, session.current/list/revoke, and the test that every router procedure is built from one of the two procedure kinds.

## Acceptance criteria
- [ ] E2E against a local Resend mock: reset and change-email flows complete
- [ ] session.revoke signs out the other device (two browser contexts)
- [ ] Procedure-kind test fails on a planted unchecked procedure
- [ ] Instrumentation: `mail.sent` / `mail.failed` (template, provider message id), `session.revoked`; no addresses in logs (asserted with `expectLogged`)

## Verification
- [ ] pnpm test:e2e account
- [ ] vp test run

## Dependencies
DN-17

## Files likely touched
- `src/modules/foundation/auth/mail.tsx`
- `src/modules/foundation/api/session.ts`
- `src/routes/_app/settings/devices.tsx`
- `test/procedures.test.ts`
