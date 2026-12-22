---
id: DN-14
title: "F11: App shell: tab bar, side rail, routes, designed states"
phase: build
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-22T13:09:27Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Root layout with the phone tab bar and desktop rail, safe areas, edge-to-edge, focus moving to <main> on navigation, routes for every tab with designed empty states, global error and not-found pages, pull-to-refresh and the swipe gesture primitive with button equivalents.

## Acceptance criteria
- [ ] Matches the approved shell prototype on the xiaomi-17-ultra Playwright profile and at 360 px and desktop
- [ ] Keyboard and screen-reader navigation work across tabs (Playwright + axe)
- [ ] No horizontal overflow at 360 px with long text (scrollWidth check)
- [ ] Before the first deploy of the shell: a web-perf audit (/cloudflare:web-perf) of the built app and an accessibility audit (/agent-skills:a11y), findings fixed or logged (owner, 2026-12-15)
- [ ] One short screen-reader run by the agent (TalkBack in an Android emulator, else Orca; 30 minutes at most), read from the speech log: the top bar title, back arrows and focus moves when a page opens and closes (owner, 2026-12-22: the app must be screen-reader and TalkBack ready; only the owner's own testing is left out)
- [ ] Instrumentation: route error boundaries report through the client-error path with the route id (browser test) (asserted with `expectLogged`)

## Verification
- [ ] pnpm test:e2e --project xiaomi-17-ultra
- [ ] owner check on the phone

## Dependencies
DN-13

## Files likely touched
- `src/routes/__root.tsx`
- `src/routes/_app/*.tsx`
- `src/components/shell/*`
- `e2e/shell.spec.ts`
