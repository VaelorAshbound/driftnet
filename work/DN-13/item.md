---
id: DN-13
title: "F10: Design system in code with /dev/kit and axe in both themes"
phase: done
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-22T12:59:25Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Implement the approved tokens in Tailwind v4, restyle the shadcn primitives used by foundation (Base UI, components.json written by hand), native switch input, glass text surfaces that pass the pixel contrast test (SPEC-foundation section 3), prefers-reduced-motion and prefers-reduced-transparency fallbacks. /dev/kit shows every component and state. Browser tests load the app CSS and run axe in light and dark.

## Acceptance criteria
- [x] axe: zero violations and zero incomplete on /dev/kit in both themes (test/browser/kit.browser.test.tsx, in CI since #70)
- [x] Pixel contrast test (worst visible pixel over the wallpaper, both themes; text 4.5:1, large text and icons 3:1) runs in CI beside axe, with a CONSTRAINTS.md row (#70; CI failed on a planted pale lilac, #71)
- [x] /dev/kit absent from the production build (e2e/built-worker.spec.ts; 404 in e2e/a11y.spec.ts)
- [x] No default shadcn styling remains (visual review against the prototype: owner, 2026-12-22)

## Verification
- [x] vp test run (browser project): `pnpm test:browser`, 452 passed
- [x] owner compares /dev/kit to the prototype (phone, 2026-12-22: "Good")

## Dependencies
DN-12, DN-4

## Files likely touched
- `src/styles/app.css`
- `src/components/ui/*`
- `src/routes/dev/kit.tsx`
- `test/browser/kit.test.tsx`
