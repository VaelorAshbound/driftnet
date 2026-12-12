---
id: DN-20
title: "F17: Observability: structured logger, request IDs, tracing, redaction, client errors"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Workers Observability on (logs and traces; 100% head sampling at this volume) in void.config.ts. One structured JSON logger for every module: `level`, `event` (named `module.thing.outcome`), `requestId`, `module`, plus `runId` for jobs. Request ID: generated per request (UUIDv7), returned as `x-request-id`, carried with `cf-ray` through Hono, oRPC context and Start server functions, and into job runs. Tracing: Cloudflare's built-in Workers tracing for requests, subrequests and DB calls; a timed wrapper for outbound fetch (host, status, durationMs, never the query string). No paid tracing vendor. Redaction (unchanged): cut length first, then emails, tokens, query strings; error text up to the first quote; Drizzle params stripped. Never put tokens in URLs we control (Observability stores full URLs, see gotchas). Client errors: `window.onerror`, `unhandledrejection` and route error boundaries post to `/api/client-errors` (rate limited, redacted, no lead data). Test helper `captureLogs()` / `expectLogged(event, fields)` for every later task's instrumentation criteria. The personal-data inventory (typed list of tables holding personal data) stays here.

## Acceptance criteria
- [ ] Every request log line carries `requestId`, and every response has `x-request-id` (Workers test)
- [ ] `expectLogged()` helper exists and is used by this task's own tests; a log line with an email, token or query string fails the redaction test
- [ ] 200,000-char input redacts in < 50 ms; a Drizzle error with params logs no param values
- [ ] A thrown client error reaches `/api/client-errors` and is logged as `client.error.reported` (browser test)
- [ ] Inventory test fails if a table with a personal-data column is missing from the list

## Verification
- [ ] vp test run

## Dependencies
DN-8

## Files likely touched
- `src/modules/foundation/log.ts`
- `src/modules/foundation/personal-data.ts`
- `test/log.test.ts`
- `src/modules/foundation/request-id.ts`
- `src/modules/foundation/http/fetch.ts`
- `src/routes/api/client-errors.ts`
- `test/support/logs.ts`
- `void.config.ts`
