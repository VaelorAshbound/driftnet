---
id: DN-23
title: "F20: Push notifications (C5): subscribe, notify, quiet hours, preferences"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
push_subscriptions table, subscribe/unsubscribe/test, preferences with mutes, notify() with dedupeKey, quiet hours from settings.schedule (hold + one summary), 404/410 deletes the subscription, URL validated against the route tree, no lead data in payloads. job-failed notifications wired into F18.

## Acceptance criteria
- [ ] A send that died between its claim and the push isn't taken for a duplicate: its retry gets
      CONFLICT, which must not end the run as done (DN-16 review)
- [ ] DB tests: duplicate dedupeKey → 'duplicate'; quiet hours → 'held-for-quiet-hours' then one summary
- [ ] Expired subscription removed on 410 (mocked push service)
- [ ] Owner receives a job-failed push on the phone and the tap opens the job
- [ ] Instrumentation: `push.sent`, `push.held`, `push.muted`, `push.duplicate`, `push.subscription_expired` with kind (no payload text) (asserted with `expectLogged`)

## Verification
- [ ] pnpm test:db push
- [ ] owner device check

## Dependencies
DN-9, DN-21, DN-22

## Files likely touched
- `src/modules/foundation/push/*.ts`
- `src/routes/_app/more/notifications.tsx`
- `src/sw.ts`
