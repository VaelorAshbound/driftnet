---
id: DN-9
title: "F6: Spike + ADR: web push from a Worker to the Xiaomi"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: S

## Description
Pick a Web Push implementation that runs on Workers WebCrypto (VAPID JWT + RFC 8291 aes128gcm), check it against current docs, and send one real notification to the owner's phone from the deployed Worker. Record the choice and rejected options in docs/adr/0001-web-push.md.

## Acceptance criteria
- [ ] A push sent by the live Worker arrives on the Xiaomi and opens a deep link when tapped
- [ ] ADR names the library/approach, version, and why

## Verification
- [ ] owner confirms on the phone

## Dependencies
DN-6

## Files likely touched
- `docs/adr/0001-web-push.md`
- `src/modules/foundation/push/send.ts (spike)`
