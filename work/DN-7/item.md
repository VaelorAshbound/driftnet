---
id: DN-7
title: "F4: Measure the Xiaomi 17 Ultra on a device diagnostics page"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: S

## Description
A dev-only /dev/device page (excluded from prerender and production nav) shows CSS viewport, DPR, measured refresh rate (rAF), safe-area insets, display-mode, browser and HyperOS gesture-bar inset, in portrait and landscape. The owner opens it on the phone (in Chrome and once installed); the numbers become docs/device-xiaomi-17-ultra.md and a Playwright device profile.

## Acceptance criteria
- [ ] docs/device-xiaomi-17-ultra.md holds the owner's real measured values
- [ ] Playwright project `xiaomi-17-ultra` uses them (viewport, DPR, touch, UA)
- [ ] /dev/* is not reachable in production

## Verification
- [ ] owner reads the page on the phone and confirms the numbers
- [ ] vp build; check dist has no /dev

## Dependencies
DN-6

## Files likely touched
- `src/routes/dev/device.tsx`
- `docs/device-xiaomi-17-ultra.md`
- `playwright.config.ts`
