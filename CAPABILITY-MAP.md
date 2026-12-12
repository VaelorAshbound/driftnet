# Capability Map: Driftnet — V1

Status: approved by the owner, 2026-12-12
Intent: `private/intent/lead-engine.md` (local only, not in the repo)

Each module gets its own spec (`SPEC-<module-id>.md`) once this map is approved.
Module ids are fixed; specs, plans, tasks and commits refer to them.

## Modules

| # | Module id | Responsibility | Depends on |
|---|---|---|---|
| 1 | `foundation` | Owner sign-in (Better Auth, 2FA), PWA shell, design system, settings (identity, legal name, offers, prices), jobs/cron/queue runtime, AI spend cap, logging | — |
| 2 | `leads` | One lead store for every source: companies, people, posts, dedupe, status, timeline, notes | foundation |
| 3 | `sources-jobs` | HN (Who is hiring, Freelancer, Show/Launch HN, job posts), Himalayas, Jobicy, RemoteJobs.org, Bluesky; remote + freelance/contract/gig filter | leads |
| 4 | `sources-places` | Monthly Overture Maps import: US + Canada, 25 categories, has a website; diff against last month | leads |
| 5 | `audit` | Audits any URL: basics (opens, HTTPS, redirects), lab speed, real-visitor speed, UI/UX, accessibility, missing features (chatbot, booking, testimonials…), AI slop. Findings mapped to offers | foundation |
| 6 | `contacts` | Finds a way to reach each lead (site emails, contact pages, post authors); records the legal basis to email them (CAN-SPAM / CASL) | leads |
| 7 | `scoring` | Fit score per lead: audit evidence, intent, freshness, fit to owner's strengths, reachability, deal value. Explains every score | leads, audit, contacts |
| 8 | `showcase` | Catalogue of the owner's example sites by category; matching a lead to its example | foundation |
| 9 | `proof-pages` | Private, unguessable page per lead: their problems, the fix offer, the matching showcase | leads, audit, showcase |
| 10 | `outreach` | Offers, AI drafts, one-tap approval queue, sending from a separate warmed domain, follow-ups, opt-out and suppression, CAN-SPAM/CASL footer | scoring, contacts, proof-pages |
| 11 | `inbox` | Receives replies, threads them to leads, groups and sorts them (interested, question, not now, unsubscribe), drafts answers | outreach |
| 12 | `pipeline` | Deals, proposals, contracts, invoices, payments, earnings vs the owner's income goals; payout route as a setting | leads, inbox |
| 13 | `public-audit` | Free public audit tool on a public site (Turnstile, rate limits); each request becomes an inbound lead | audit, leads, proof-pages |
| 14 | `radar` | Product ideas ranked from repeated audit findings and inbox questions; which messages, offers and categories win | audit, outreach, inbox, pipeline |

Arrows point one way; no cycles.

## Build order

Loop first, then the rest. Modules on one line can be built in parallel.

1. `foundation`
2. `leads`
3. `sources-places` · `sources-jobs` · `audit` · `showcase`
4. `contacts`
5. `scoring` · `proof-pages`
6. `outreach`
7. `inbox`
8. `pipeline` ← the daily loop is complete here
9. `public-audit`
10. `radar`

## Assumptions (correct any before module specs start)

1. Default stack from `~/Projects/CLAUDE.md`: Void + TanStack Start on Workers, Hono + oRPC,
   Neon + Drizzle, Better Auth, AI SDK + OpenRouter.
2. One owner account; sign-up is closed.
3. The Overture import can't run inside a Worker (the monthly data is hundreds of GB of
   GeoParquet). It runs as a monthly GitHub Actions job with DuckDB that reads only the
   needed rows and loads the result into Neon.
4. Lab speed from the PageSpeed Insights API, real-visitor speed from the CrUX API (both
   free); screenshots and the UI/UX/AI-slop review from Cloudflare Browser Run + an AI model.
5. Cold email is **not** sent through Resend: Resend's usage policy likely forbids
   unsolicited email (to verify in the `outreach` spec). Resend stays for the app's own
   mail (sign-in, invoices).
6. The public audit tool lives on a RuntimeDrift subdomain; the owner app is on its own
   private subdomain.
7. The legal name is stored privately and is only ever rendered into proposals, contracts
   and invoices.
