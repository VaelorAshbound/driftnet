---
id: DN-4
title: "F1: Scaffold the app: Start + Void framework mode + Vite+ + React Compiler"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Create the single-package app: TanStack Start with Void in framework mode (voidPlugin() before tanstackStart()), Vite+ on pnpm, TypeScript 7, React 19.3 with the Rust React Compiler (pinned exactly, logDiagnostics, panicThreshold all_errors). Apply the scaffold gotchas up front: fmt.ignorePatterns for work/docs/tasks/SPEC*/void.lock.json, `void init --tsconfig`, `prepare: void prepare`, workerd allowBuilds, cloudflare.main = src/server.ts, app plugins off under VITEST, pin @cloudflare/vite-plugin as the gotchas say for the Void version chosen.

## Acceptance criteria
- [ ] `vp dev` serves a placeholder page and `/api/health` (Hono) answers 200
- [ ] `vp check`, `vp test run`, `vp build` all pass on a fresh clone
- [ ] Compiler test: every src/**/*.tsx passes oxc-transform-react with all_errors

## Verification
- [ ] vp check && vp test run && vp build
- [ ] fresh clone in /home (not /tmp): pnpm install, same three commands

## Dependencies
None

## Files likely touched
- `package.json`
- `vite.config.ts`
- `void.config.ts`
- `tsconfig.json`
- `src/server.ts`
- `src/routes/__root.tsx`
- `test/compiler.test.ts`
