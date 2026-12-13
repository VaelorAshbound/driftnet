---
id: DN-10
title: "F7: Spike + ADR: service worker and installability in TanStack Start"
phase: done
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-13T18:36:23Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: S

## Description
Decide how the service worker is built (Serwist, Workbox-style plugin, or hand-written) under Vite+/Start/Void, check it against docs, and prove install on the Xiaomi: manifest (maskable + monochrome icons), standalone, splash, theme color for light/dark. ADR docs/adr/0002-service-worker.md.

## Acceptance criteria
- [x] The live app installs on the Xiaomi and opens standalone with icon and splash
- [x] Chromium reports no installability errors (`e2e/install.spec.ts`, `Page.getInstallabilityErrors`, every PR). Reworded with owner approval 2026-12-13: Lighthouse 13 dropped its installable audit
- [x] ADR records the choice and the caching strategy for later (F20)

## Verification
- [x] owner installs on the phone
- [x] Lighthouse on the live URL

## Dependencies
DN-6

## Files likely touched
- `public/manifest.webmanifest`
- `public/icons/*`
- `src/sw.ts`
- `vite.config.ts`
- `docs/adr/0002-service-worker.md`
