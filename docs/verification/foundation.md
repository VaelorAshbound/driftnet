# Foundation: acceptance

The 12 success criteria of `SPEC-foundation.md`, checked on 2026-12-25 against the live version
`aef3da7`. "Proof" names what anyone can run again. Open boxes wait for the owner or a deploy.

| # | What | Proof | State |
|---|------|-------|-------|
| 1 | Installs, opens on its own with icon and splash | the owner's phone and desktop | phone: yes; desktop: open |
| 2 | Passkey, password with a code, sign-up closed | `test/sign-in.test.ts` ("sign-up is closed: 403"), `e2e/auth.spec.ts`, `test/passkey.test.ts` | tests: yes; fingerprint on the phone: yes; on the desktop: not tried by hand (owner, 2026-12-25) |
| 3 | A failed job: a row, a push, and its tap opens it | `src/server/jobs.test.ts`, `test/db/push.test.ts`, a made-up job in production (2026-12-25) | yes |
| 4 | Settings save and read back; the legal name on no public route | `test/db/settings.test.ts`, `settings/checks.test.ts`, `test/boundaries.test.ts` | yes |
| 5 | 20 calls at once with a cent left: none passes the cap | `test/db/spend.test.ts` | yes |
| 6 | Airplane mode: kept screens, a banner, no writes | `e2e/offline.spec.ts`, the owner's phone | yes |
| 7 | axe: nothing, on every screen, both themes | `e2e/a11y.spec.ts` (a test fails when a route is missing), `pnpm a11y:live` | yes |
| 8 | Lighthouse: performance 95 or more, accessibility 100 | live sign-in page, three runs: 98, 99, 100 and 100 each; Today in CI | yes |
| 9 | Idle, Neon costs under $5 a month | below | yes |
| 10 | Boundary checks, each seen to fail | `test/boundaries.test.ts`, `api/rpc.test.ts` | yes |
| 11 | One key, one run; other payload refused; replay answers the same | `test/db/idempotency.test.ts`, `test/db/jobs.test.ts` | yes |
| 12 | Every error code has its status; no stack, SQL or personal data | `api/rpc.test.ts`, `db.test.ts`, `src/server/client-errors.test.ts` | yes |

## The database asleep

Neon's own list of operations shows it: awake for the hourly look at the jobs, and asleep about five
minutes later. That is 24 × 5 minutes a day at 0.25 CU, so about 15 CU-hours a month: $1.60 at
$0.106 per CU-hour (Launch), and nothing on the free plan (100 CU-hours).

## Events seen in production

Seen in Workers Observability, from real use: `foundation.request.completed`,
`foundation.rpc.completed`, `foundation.db.slow`, `foundation.sign-in.succeeded`,
`foundation.sign-in.failed`, `foundation.passkey.registered`, `foundation.mail.failed`,
`foundation.push.sent`, `foundation.health.denied`, `client.error.reported`,
`push.subscription.added`, `job.schedule.ticked`, `job.run.started`, `job.run.finished`.

The others tell of failures, AI calls and mails. Those need a failure, the OpenRouter key or the
Resend key; until then `expectLogged` in their tests is the proof.

## Open

- [x] Sign in with the fingerprint on the phone (2026-12-25)
- The same on the desktop: dropped by the owner (2026-12-25). `e2e/passkey.spec.ts` does it in desktop
  Chrome with a virtual authenticator; password and code stay the way in there
- [x] Installed on the desktop: its own window and icon (2026-12-25: Chromium on Linux, no address
  bar, its own entry in the launcher)
- [x] A failed job's notification reaches the phone, and its tap opens the job (2026-12-25: sent 6 s
  after the job failed)
- [x] Rate limits still count by visitor since the Worker runs beside the database (2026-12-25: the
      live counts stand under each device's own address; DN-53's log. Not used up on purpose)
