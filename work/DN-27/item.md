---
id: DN-27
title: "F24: Foundation acceptance pass: Lighthouse, axe, device, costs"
phase: done
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-25T21:04:44Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: S

## Description
Run every success criterion in SPEC-foundation.md against production: Lighthouse mobile (median of 3, live) Performance >= 95 and Accessibility 100, axe on every screen both themes, owner device checklist on the Xiaomi (install, passkey, push tap, safe areas, dark mode, 120 Hz scroll, airplane mode), Neon compute_unit_seconds shows the compute sleeping. Add new gotchas to ~/Projects/gotchas.md.

## Acceptance criteria
- [x] All 12 success criteria checked off with evidence linked in wi log
- [x] Owner signs off on the device checklist (2026-12-25)
- [x] Every instrumentation event named in DN-5..DN-26 is visible in Workers Observability from a real production run (list in docs/verification/foundation.md). Not seen there: those of failures, AI calls and mails, which need a failure or a key; `expectLogged` in their tests is the proof, and the owner accepted that with the rest

## Verification
- [x] Lighthouse x3 on app.runtimedrift.dev
- [x] owner device session

## Dependencies
DN-18, DN-19, DN-23, DN-25, DN-26

## Files likely touched
- `docs/verification/foundation.md`
- `~/Projects/gotchas.md`
