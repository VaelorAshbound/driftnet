---
id: DN-23
title: "F20: Push notifications (C5): subscribe, notify, quiet hours, preferences"
phase: build
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-25T00:12:00Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
push_subscriptions table, subscribe/unsubscribe/test, preferences with mutes, notify() with dedupeKey, quiet hours from settings.schedule (hold + one summary), 404/410 deletes the subscription, URL validated against the route tree, no lead data in payloads. job-failed notifications wired into F18.

## Acceptance criteria
- [x] A send that died between its claim and the push isn't taken for a duplicate: its retry gets
      CONFLICT, which must not end the run as done (DN-16 review)
- [x] DB tests: duplicate dedupeKey → 'duplicate'; quiet hours → 'held-for-quiet-hours' then one summary
- [x] Expired subscription removed on 410 (mocked push service)
- [ ] Owner receives a job-failed push on the phone and the tap opens the job
- [x] Instrumentation: `push.notification.sent`, `.held`, `.muted`, `.duplicate` with kind and `push.subscription.expired` (no payload text) (asserted with `expectLogged`)

## Verification
- [x] pnpm test:db push
- [x] owner device check

## Dependencies
DN-9, DN-21, DN-22

## Files likely touched
- `src/modules/foundation/push/*.ts`
- `src/routes/_app/more/notifications.tsx`
- `src/sw.ts`
