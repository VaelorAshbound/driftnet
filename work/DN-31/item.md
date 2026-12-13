---
id: DN-31
title: "F3b: CSP violation reporting and Trusted Types report-only"
phase: backlog
priority: medium
parent: DN-3
origin: DN-6
created: 2026-12-13T06:18:31Z
updated: 2026-12-13T06:18:31Z
---

Module: foundation · Spec: SPEC-foundation.md · Size: S

## Description
Collect CSP violation reports so a policy break in production is seen, not silent. Add a Reporting-Endpoints header and a report-to directive on page and no-content policies, pointing to a rate-limited POST /api/csp-reports that validates the body (Zod, size cap), logs a structured event (no PII, URL path only) and returns 204. Add Content-Security-Policy-Report-Only: require-trusted-types-for 'script' to find DOM XSS sinks before enforcing Trusted Types.

## Acceptance criteria
- [ ] A violation in the browser reaches the endpoint and shows in Workers Observability by event name
- [ ] The endpoint is rate limited (429 with Retry-After), rejects oversize and malformed bodies, and never echoes input
- [ ] Trusted Types runs report-only with zero reports on every page

## Verification
- [ ] Vitest for the handler; Playwright: injected violation produces one report
- [ ] Security review of the new public endpoint

## Dependencies
DN-6

## Files likely touched
- `src/lib/csp.ts`
- `src/server/csp-reports.ts`
- `src/server/api.ts`
- `void.config.ts` (rate limit binding)
- `e2e/csp.spec.ts`
