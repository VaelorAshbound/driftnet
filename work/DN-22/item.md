---
id: DN-22
title: "F19: Settings (C2): sections, versions, legal identity, settings screens"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
settings table (section, value jsonb, version), readSettings with NOT_SET/INVALID, settings.get/update with expectedVersion, legal section with readLegalIdentity importable only by pipeline (boundary rule), TanStack Form screens per section (form-level validation, app form hook), offers seeded with the owner's prices.

## Acceptance criteria
- [ ] Stale expectedVersion → CONFLICT (two-tab e2e)
- [ ] Sentinel test: a stored legal name never appears in any public route response
- [ ] Instrumentation: `settings.updated` (section, version) and `settings.conflict`; never the values (asserted with `expectLogged`)
- [ ] dependency-cruiser rule: only `pipeline` may import `readLegalIdentity`; fails on a planted import

## Verification
- [ ] pnpm test:db settings
- [ ] pnpm test:e2e settings

## Dependencies
DN-15, DN-14

## Files likely touched
- `src/modules/foundation/settings/*.ts`
- `src/routes/_app/more/settings/*.tsx`
- `test/legal-sentinel.test.ts`
