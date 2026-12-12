---
id: DN-6
title: "F3: First deploy to app.runtimedrift.dev with hardened Worker entry"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
void connect --platform cloudflare, declare routes/workers_dev/preview_urls before any secret, custom domain app.runtimedrift.dev, Smart Placement, html_handling drop-trailing-slash. Patch Void's /__void/queue and /__void/scheduled routes out (pnpm patch, test the patched text). Security headers in the Worker entry and _headers (strict CSP, HSTS off until decided, noindex + robots disallow). Check zone 'Always Use HTTPS'.

## Acceptance criteria
- [ ] https://app.runtimedrift.dev serves the placeholder; http redirects to https
- [ ] POST /__void/queue and /__void/scheduled answer 404 in production
- [ ] Every response (including the Worker's 404) carries the header list; X-Robots-Tag noindex
- [ ] Instrumentation: the live health request appears in Workers Observability with its `requestId`, and its trace shows the DB span
- [ ] The accessibility (axe) and performance (Lighthouse) rows in CONSTRAINTS.md are switched on against the live URL

## Verification
- [ ] curl -sI checks against the live host
- [ ] Workers test for the header list vs _headers

## Dependencies
DN-5

## Files likely touched
- `void.config.ts`
- `patches/void@*.patch`
- `src/server.ts`
- `public/_headers`
- `public/robots.txt`
