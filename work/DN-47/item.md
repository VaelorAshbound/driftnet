---
id: DN-47
title: "Two existing checks get stricter: the live check and the privacy list"
phase: build
priority: medium
parent: DN-3
origin: DN-16
created: 2026-12-23T19:08:21Z
updated: 2026-12-24T05:20:32Z
---

Both checks have a line that has to change to become stricter, and the floor guard counts every
changed `expect` line as a loosened test. So this needs an exception row in `CONSTRAINTS.md` (W5)
and the owner's approval of it (`FLOOR_CHANGE_APPROVED`, and the PR label); DN-16 left it out.

1. `src/modules/foundation/personal-data.test.ts`, "the real inventory is valid against the real
   tables": it compares the list with no tables at all. Compare it with the ones in
   `db/schema/index.ts` (`getTableConfig`), and list `idempotency_keys.payload_hash` as not
   personal: a one-way hash, only compared with a retry's, gone after 30 days. The same for
   `claim_id`, if the check asks: a random id for one attempt.
2. `scripts/live-check.test.ts`: 12 checks instead of 11. The new one asks the live app for
   `POST /__void/migrate` and wants our own 404. A deploy straight to Cloudflare doesn't add that
   route in Void 1.14; this notices if a later version does.

Before the first table with personal data (DN-17).

## Acceptance criteria
- [x] A personal-looking column that isn't in `PERSONAL_DATA` fails the unit tests.
- [x] `pnpm live-check` fails when `/__void/migrate` answers anything but our 404 page.
