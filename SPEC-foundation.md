# Spec: foundation — V1

Status: approved by the owner, 2026-12-12
Module 1 of 14 in [CAPABILITY-MAP.md](CAPABILITY-MAP.md). Work item: DN-2.
Intent: `private/intent/lead-engine.md` (local only, not in the repo)

## Objective

Everything the other 13 modules stand on, and nothing they own. When `foundation` is done,
the owner can install Driftnet on the Xiaomi 17 Ultra and on desktop, sign in with a
fingerprint, see an empty but finished-looking app, set their identity and offers, and get a
push notification from a test job. Every later module plugs into this shell without
touching auth, layout, jobs or spend control.

### User stories

1. As the owner, I install Driftnet from Chrome on my phone and it opens full-screen with
   its own icon and splash, like a native app.
2. As the owner, I sign in once with my fingerprint (passkey) and stay signed in on my own
   devices; a stolen password alone can't get in.
3. As the owner, I get a push notification ("8 drafts ready to approve") and one tap opens
   the exact screen.
4. As the owner, I set my public identity, my private legal name, the registered company's
   footer details, my offers and prices once, and every later module reads them.
5. As the owner, I set a monthly AI spend cap and a running-cost view, and nothing can
   pass the cap.
6. As the owner, I open the app on a bad connection and still see the last data I loaded,
   with a clear "offline" state instead of a broken page.

## Scope

### 1. Sign-in (Better Auth, rules from `~/Projects/guides.md`)

- One owner account, created by a one-time setup command. Sign-up is closed.
- Session checked on the server, cookie-based sessions; `better-auth/minimal` with the
  Drizzle adapter.
- Sign-in methods: **passkey** (`@better-auth/passkey`, primary, phone fingerprint and
  desktop), email + password as fallback, **two-factor (TOTP + backup codes)** required for
  the password path.
- Email verification, password reset, change password, change email (Resend).
- Turnstile captcha on sign-in and reset; built-in rate limiter stored in the database.
- "Last signed in with …" on the sign-in page.
- A list of active sessions/devices with "sign out this device".

### 2. App shell and PWA

- Installable PWA: web app manifest, icons (including maskable and monochrome), standalone
  display, theme color matched to light and dark mode, Android splash.
- Service worker: app shell cached; last-loaded screens readable offline (read-only);
  writes need a connection and say so plainly.
- Web Push (VAPID) with notification actions that deep-link to a screen. Owner can mute
  per kind (drafts ready, reply received, payment received, job failed).
- Layout: bottom tab bar on phone (thumb reach), side rail on desktop. Tabs for the daily
  loop: **Today**, **Leads**, **Approve**, **Inbox**, **Deals**; More for the rest.
  Later modules fill the tabs; foundation ships them with designed empty states.
- Safe areas (`env(safe-area-inset-*)`), edge-to-edge on Android, 120 Hz-smooth motion,
  `prefers-reduced-motion` respected.
- Gestures where they help: swipe a card to approve or skip (used by `outreach`), pull to
  refresh. Foundation provides the gesture primitives; each has a visible button too.

### 3. Design system

- **Direction (owner, 2026-12-12):** its own look, not RuntimeDrift's. Apple-grade, in the
  spirit of Liquid Glass: translucent, light-bending chrome (tab bar, sheets, toolbars,
  notification surfaces) over content, physical spring motion, interruptible gestures. Plus
  its own flair, so it is spectacular rather than an iOS copy. (Since DN-11, glass also
  carries content: cards, the sheet and the toast; see the guardrails.)
- **Guardrails for glass:** text may sit on glass (cards, sheet, toast) only when its
  worst visible pixel, measured as drawn over the wallpaper in both themes, meets
  WCAG 2.2 AA: 4.5:1 for text, 3:1 for large text and icons. The pixel test in
  `docs/design/tokens.md` measures it; DN-13 makes it run in CI beside axe.
  No gradient sits behind text, so axe has no `incomplete` (see gotchas: axe `incomplete`
  on gradients and see-through colors). Every glass surface has a solid fallback for
  `prefers-reduced-transparency` and for low-power moments. (Changed by the owner,
  2026-12-14, DN-11: it was "glass is for chrome, never behind body text"; the owner chose
  glass cards, and the audits showed only gradients block axe.)
- **Process:** every screen is prototyped first with `/prototype` (owner, 2026-12-12) and
  approved by the owner before it is built into the app. Then the `apple-design` and
  `emil-design-eng` skills drive motion, gestures and polish; `find-animation-opportunities` and `improve-animations` review each screen.
  An AI-slop detector runs on every screen before review (the owner named "impeccable
  detect"; to be checked against its docs before adoption).
- Considered type scale, color tokens (light + dark), spacing, radius, blur and motion
  tokens. Never default shadcn styling.
- **Tuned for the Xiaomi 17 Ultra:** the first build task measures the phone itself (CSS
  viewport, device pixel ratio, refresh rate, cutout and gesture-bar safe areas, browser)
  with a tiny diagnostics page, and those numbers become the primary design target and the
  Playwright device profile. Other sizes (360 px phones, tablets, desktop) must still work.
- shadcn/ui + Tailwind v4 as the base layer, restyled with these tokens.
- Designed states for every screen kind: loading (skeleton), empty, error, offline,
  "nothing to do today" (a win state, not a blank).
- A `/dev/kit` page showing every component and state (dev only, never built for
  production).

### 4. Settings (read by every module through one typed API)

- **Identity:** public name (Vaelor Ashbound), brand (RuntimeDrift), portfolio and team
  URLs, signature.
- **Legal identity (private):** legal name, shown only in proposals, contracts and
  invoices. Never rendered on proof pages, public audit, logs or analytics.
- **Company footer:** the registered company's name and postal address, the
  "RuntimeDrift is a team within <company>" line, past-client flag (off by default).
- **Offers:** the owner's own list, each with a name, a price range and a range of days.
  It starts empty: this repository is public, so the prices are typed in, never seeded.
- **Goals:** monthly income goals for the pipeline view.
- **Working hours and time zone:** quiet hours for notifications and send windows.

### 5. Jobs runtime

- Crons and queues through Void, set up the way the gotchas require: hand-declared queues,
  try/catch with logging around every handler, a `job_runs` table recording each run's
  start, end, outcome and error (redacted).
- A dead-letter path: a job that fails its last attempt writes a "failed" row and sends a
  push notification.
- Schedules no tighter than every 15 minutes against Neon (keeps the compute able to
  sleep; see gotchas "Neon: a 5-minute cron").
- The Void internal routes (`/__void/queue`, `/__void/scheduled`) patched out.

### 6. AI and spend control

- AI SDK + OpenRouter behind one module-level function per task (`classify`, `draft`,
  `review-ui`…), each with a chosen model, input-size bound and output schema.
- Monthly cap in dollars, read field by field (fallback $0, never a default).
- Reserve-then-settle accounting under an advisory lock, so parallel calls can't pass the
  cap.
- A **Costs** screen: this month's spend by service (AI, browser runs, email, database),
  against the $50–100 budget.

### 7. Data, logging and observability

- Neon Postgres via Hyperdrive, Drizzle via `void/db`; app connects as a limited role,
  migrations as owner. The app's queries stop after 10 seconds, it has at most 120
  connections, and it runs only the functions of ours it was given (DN-30).
- Every table holding personal data is listed in one place (for later export/delete).
- A redactor for logs and job errors: cut length first, drop emails, tokens, query params;
  error text stored only up to its first quote. The value after a name such as
  `password=` or `api_key:` goes too (DN-39).
- What a library prints by itself becomes one of our lines, redacted and with the request
  ID; a page that crashes while it is drawn answers 500 (DN-39).
- Observability (added 2026-12-12, owner): Workers Observability logs and traces on; one
  structured JSON logger (`event` named `module.thing.outcome`, `requestId`, `module`,
  `runId` for jobs); a request ID per request, returned as `x-request-id` and carried
  through Hono, oRPC, Start server functions and job runs; timed outbound fetch; client
  errors reported to `/api/client-errors`. Every production feature emits named events,
  asserted in tests with `expectLogged()`.
- Quality bar (added 2026-12-12, owner): `CONSTRAINTS.md` defines the enforced checks
  (types, lint, coverage of changed lines, secrets, dependencies, code scanning, module
  boundaries via dependency-cruiser, accessibility, performance) and CI runs them on every
  PR.
- Security headers set in the Worker entry and `_headers`; HSTS decided on purpose; strict
  CSP (no `unsafe-inline`).

### 8. Hosting

- Owner app at **`app.runtimedrift.dev`** (owner, 2026-12-12), not indexed (`noindex`,
  `robots.txt` disallow).
- Database: Neon, region **`aws-us-east-1`** (owner, 2026-12-12): near the leads, the
  prospects' pages and GitHub Actions. The Worker is placed beside
  it, so the owner's screens cost one long round trip per request; the full DB test suite
  runs in CI, locally only changed files.
- Plans already paid by the owner: **Cloudflare Workers Paid ($5/month)** and **Neon
  Launch** (usage-based). Foundation must keep Neon able to scale to zero (no job more
  often than every 15 minutes).
- Public surfaces (proof pages, public audit) are separate routes or a separate Worker,
  decided in their own specs; foundation only reserves the boundary.

## Contracts

Foundation is the provider for every other module, so its interfaces are fixed here,
before any code. Designed with `api-and-interface-design`; oRPC semantics checked
against its docs (Context7, 2026-12-12). Corrected in DN-4: the stable oRPC is 1.17
(2.0 is beta), so the status lives on each error definition, not in a handler map. Changes after approval are **additive only**
(new optional fields, new procedures, new enum members behind a default); a breaking change
needs a delta spec.

### C0. Shared rules (every module follows these)

**Module boundary.** Each module exposes at most three entry points:

```
src/modules/<id>/index.ts      → server-side API for other modules (functions + types)
src/modules/<id>/contract.ts   → oRPC contract for the UI (schemas only, no server imports)
src/modules/<id>/client.ts     → what the screens of other modules use (browser only, ADR 0015)
```

- Other modules import only `#/modules/<id>` (the index), `#/modules/<id>/contract` or, in
  their `ui/`, `#/modules/<id>/client`.
  Never a module's `schema.ts`, `db`, or internals. dependency-cruiser rules (see
  `CONSTRAINTS.md`) fail on a violation, in `check:fast` and in CI. A `contract.ts` may
  import only `src/lib` (which can't use Node), other contracts, `zod` and
  `@orpc/contract`.
- Cross-module foreign keys are written by hand in the migration, not with Drizzle
  `.references()` across modules (gotchas, "Void migrations").
- Dependencies follow `CAPABILITY-MAP.md` direction; dependency-cruiser also fails on an
  import that points the wrong way (e.g. `leads` importing `outreach`).

**IDs.** UUIDv7 everywhere, branded per entity, made only by the database or one
`newId()` helper; `idSchema()` reads one from outside (`src/lib/ids.ts`):

```ts
type Id<B extends string> = string & { readonly __brand: B };
export type OwnerId = Id<"Owner">;
export type JobRunId = Id<"JobRun">;
// later modules: LeadId, AuditId, DraftId, DealId …
```

**Errors: one rule, two shapes.**

- *Expected outcomes* (cap reached, not found, conflict, nothing to do) are **values**:
  discriminated unions with `ok: true | false` and a `reason` code.
- *Bugs and infrastructure failures* (DB down, programmer error) **throw**.
- At the oRPC boundary, expected failures become typed oRPC errors declared with
  `.errors({...})` on the contract; the client gets `{ code, message, data? }`.
  `message` is human-readable and never contains personal data, stack traces or SQL.
- Error codes are `UPPER_SNAKE`, one shared list, defined once as an error map
  (`{ CODE: { status, message } }`) that every contract spreads into `.errors(...)`
  (oRPC 1.17 keeps `status` on the definition; if we move to 2.x, the same table becomes
  the handler's `errorStatusMap`, where unmapped codes fall back to 400):

| Code | HTTP | Meaning |
|---|---|---|
| `UNAUTHORIZED` | 401 | No valid session |
| `FORBIDDEN` | 403 | Signed in but not allowed (also: public route asked for owner data) |
| `NOT_FOUND` | 404 | No such item |
| `CONFLICT` | 409 | Stale `version`, or an in-flight duplicate of the same idempotency key |
| `IDEMPOTENCY_KEY_REUSED` | 422 | Same key, different payload |
| `VALIDATION_FAILED` | 422 | Input failed its schema (`data` = field issues) |
| `RATE_LIMITED` | 429 | `data.retryAfterSeconds` |
| `SESSION_NOT_FRESH` | 403 | Signed in more than 15 minutes ago, for what needs a recent sign-in |
| `SPEND_CAP_REACHED` | 402 | AI/service budget for the month is used up |
| `UPSTREAM_FAILED` | 502 | A third-party service failed or answered something invalid |
| `INTERNAL` | 500 | Anything else; details only in redacted logs |

The map is `API_ERRORS` in `foundation/contract.ts`; contracts start from its
`contractBase`. `createRpcHandler` (`foundation/api/rpc.ts`, mounted at `/api/rpc`) lets
nothing else out (DN-15):

- A thrown shared code keeps its message, and only the `data` its row declares. Input that
  fails its schema, isn't JSON or is over 256 KiB is `VALIDATION_FAILED` with
  `data.issues` (`path`, `message`; at most 20, texts cut at 200 characters). All the
  rest, a bug or an answer that breaks its own contract, is `INTERNAL` with a fixed
  message.
- Calls are POST: any other method gets the API's 404 and runs nothing. Another site's
  (`Sec-Fetch-Site`, or `Origin` from a browser too old for it) get `FORBIDDEN`.
- Logs: `foundation.rpc.completed` (`procedure`, `durationMs`), and
  `foundation.rpc.failed` with `code` and the wrong `fields` by name, never their values:
  `warn`, or `error` with the redacted cause for a 5xx.
- No streamed answers (event iterators): an error after the first item skips all of this.
- `.use()` for sign-in goes on the implementer, `implement(contract).use(…)`: on a single
  procedure it runs after the input check, so a stranger would get field errors. Every
  contract declares its `.output()`: without one, all the handler returns goes out.

Plain Hono routes (webhooks, public pages' JSON) use the same body shape:
`{ "error": { "code": "…", "message": "…" } }`. The exceptions are the health checks,
status documents for monitors (DN-5, split in DN-6): public `GET /api/health` answers
200 `{ "status": "ok" }` from the Worker alone, never touching the database; the
owner's `GET /api/health/db` (HEALTH_TOKEN secret in the `x-health-token` header,
otherwise the API's 404) answers 200 `{ "status": "ok" }` when the database answered
`select 1` as the app role within 5 s, else 503 `{ "status": "down" }`. Uptime monitors
poll `/api/health` only: polling `/db` would keep Neon's compute awake (and billed)
around the clock.

**Lists.** Cursor pagination only (keyset on `(createdAt, id)`, which Postgres can read
backward from a plain ascending index; see gotchas, Drizzle `.desc()`):

```ts
type PageInput = { cursor?: string; limit?: number };      // limit 1–100, default 25
type Page<T> = { items: T[]; nextCursor: string | null };  // cursor is opaque base64url
```

In code (`src/lib/page.ts`): `.input(PageInput)`, `.output(pageSchema(Item))`, and
`toPage(rows, limit)` over a query for `limit + 1` rows. The handler gets the cursor
decoded; one we didn't write is `VALIDATION_FAILED`. A paged table keeps `createdAt` as
`timestamptz(3)`: a `Date` holds milliseconds, so microseconds would skip rows.

**Updates.** Partial (`patch`) with optimistic concurrency: every editable record has an
integer `version`; an update sends `expectedVersion` and gets `CONFLICT` if it's stale.
Two tabs or phone + desktop can't silently overwrite each other.

**Idempotency.** Every state-changing call that can be retried (jobs, sends, push, spend)
takes an `idempotencyKey` derived from the intent (e.g. `notify:v1:draft-batch:2026-12-12`),
never from the attempt. The key is claimed with an `INSERT` into a table with a unique
constraint on `(scope, key)`, storing a hash of the payload. Same key + same payload →
replay the stored result; same key + different payload → `IDEMPOTENCY_KEY_REUSED`;
same key still in flight → `CONFLICT`. Work that stopped halfway stays in flight: nobody knows
whether it happened. Only work that surely didn't is given back (`release()`), and only by the
attempt that claimed it. Keys are kept 30 days, longer than any retry or dead-letter replay path
(jobs give up after at most 24 h). `claim()` in `#/modules/foundation` does this and logs
`foundation.idempotency.replayed`, `.key-reused` and `.conflict` with the scope, never the key
or the payload (DN-16).

**Time and money.** Timestamps are `Date` in code and `timestamptz` in the DB (oRPC's RPC
protocol carries `Date` natively); money is integer cents with a `currency` field
(`"USD"` in V1).

**Untrusted data.** Anything from outside (third-party APIs, scraped pages, the public
form, AI output) is parsed with Zod at the edge where it enters; internal calls between
modules trust their types.

### C1. Auth and session

```ts
// src/modules/foundation/contract.ts
export type OwnerSession = {
  ownerId: OwnerId; sessionId: Id<"Session">; method: "passkey" | "password"; expiresAt: Date;
};

// src/modules/foundation/index.ts: a module's procedures start with one of these two,
//   implement(contract).$context<RpcContext>().use(ownerOnly)
/** Throws UNAUTHORIZED, before the input is looked at. Adds { owner: OwnerSession }. */
export const ownerOnly: /* oRPC middleware */;
/** For public routes (proof pages, public audit): on purpose, no owner in the context. */
export const openToAll: /* oRPC middleware */;
/** What every call brings: { requestIp, db, readSession, mailer, origin, secret, mayTry }. */
export type RpcContext;

/** For TanStack Start server functions: same check, as Start middleware. Comes with the first
 *  one that reads data. */
export const ownerMiddleware: /* createMiddleware({ type: "function" }).server(...) */;
```

- A test (`test/access.test.ts`) lists every procedure in the root router and fails if any
  starts with neither `ownerOnly` nor `openToAll` (no third, unchecked kind).
- Session is checked on the server on every call (Better Auth cookie session, looked up in
  the database: signing out counts at once); nothing in the client decides access. A session
  lasts 7 days and is renewed when used, at most once a day, for 30 days in all (DN-19).
- Pages hold no data, but for `/leads`: for the others the cookie's signature and its shape
  (`auth/cookie.ts`) are enough, checked in the Worker's entry.
  Without it, any address leads to `/sign-in` (ADR 0008).
- `/leads` brings its first leads, only when somebody opens it and the database knows their
  session. No cache and no service worker keeps such a page (ADR 0017).

UI contract (`foundation/contract.ts`, all owner-only but `account.followEmailLink`):

| Procedure | Input | Output |
|---|---|---|
| `session.current` | — | `OwnerSession` |
| `session.list` | — | `{ sessionId, device, lastSeenAt, isCurrent }[]` |
| `session.revoke` | `{ sessionId }` | `{ revoked: boolean }` (idempotent: already gone → `false`) |
| `session.revokeOthers` | — | `{ revoked: number }`; `SESSION_NOT_FRESH` on a sign-in older than 15 minutes |

| `account.get` | — | `{ email, backupCodesLeft, emailChange: { newEmail, waitsFor: "old" \| "new" } \| null }` |
| `account.changeEmail` | `{ newEmail }` | `{ sent: true }`; `SESSION_NOT_FRESH`, `UPSTREAM_FAILED` when the mail didn't go out |
| `account.cancelEmailChange` | — | `{ cancelled: boolean }` |
| `account.followEmailLink` (public) | `{ token }` | `{ result: "sent-to-new" \| "changed" \| "expired" }` |

Signing any other device out also ends "Trust this device" everywhere (DN-19): nothing keeps which
browser a trust belongs to.

Sign-in, passkey, TOTP, a forgotten or new password and new backup codes use Better Auth's own
endpoints under `/api/auth/*`; Driftnet does not wrap them. Another email is ours (ADR 0010).

Account mail (DN-19, `foundation/mail`): every link works once, for 1 hour, and carries its token
behind the `#`, where no server, log or referrer sees it; the database keeps only a hash. A reset
link asks Turnstile first, answers the same for any address, and three an hour are mailed. A new
password has at least 12 characters and ends every waiting link and half sign-in, and so does a
new email; after a reset every sign-in and trusted device ends too, and the second step is still
asked. Five changes of the email an hour may be asked for. The owner gets a mail when the
password, the email, a passkey or the backup codes changed, and when somebody typed the right
password and a wrong code (once an hour at most). Logged: `foundation.mail.sent` and `.failed`
(template and Resend's id, never an address), `foundation.password.*`, `foundation.email.*`,
`foundation.backup-codes.renewed`.

Tables: `users`, `sessions`, `accounts`, `verifications`, `two_factors`, `rate_limits` (DN-17) and
`passkeys` (DN-18) are Better Auth's, `sessions.method` is ours. The database itself keeps sign-up
closed: `users` holds one row at most, and the app's role can't add or remove a user, a password
or an authenticator. Only `pnpm owner:create`, as the owner role, can. The app may change the
password, the email, the backup codes and the count of wrong codes, no other column (DN-19).

Reachable (DN-17, `src/server/auth.ts`): only the endpoints on a list, `POST` as same-origin JSON;
the three passkey endpoints that only read or start something are `GET`. `/sign-up/*` is 403, the
rest of Better Auth 404, so an update opens nothing by itself. Its answers pass through as they
are, except 429, which is C0's `RATE_LIMITED`. A session is made only on a path that
`METHOD_BY_PATH` (`foundation/auth/session-rules.ts`) names, and never for an account without a second
step. Tries: 5 a minute per client IP and endpoint, in the database, 10 for the passkey ones; ten
wrong codes lock the second step for 15 minutes.

Passkeys (DN-18): for `app.runtimedrift.dev` only, always with the finger, face or screen lock
(`userVerification: "required"`), so one is both steps in one. Adding or removing one needs a
sign-in of the last 15 minutes, renaming doesn't. A challenge lives 5 minutes and counts once.
Better Auth's client isn't used: `ui/passkey.ts` asks the browser with `@simplewebauthn/browser`.
Logged: `foundation.passkey.registered`, `.renamed`, `.removed`, and every sign-in or refusal with
its reason, as for the password.

### C2. Settings

Settings are split into **sections**. Each section has its own schema, its own `version`,
and its own visibility. Private data lives in a section only one module can read.

```ts
type SettingsSections = {
  identity:   { publicName: string; brand: string; portfolioUrl: string; teamUrl: string; signature: string };
  company:    { registeredName: string; postalAddress: PostalAddress; teamLine: string; isPastClient: boolean };
  offers:     { items: Offer[] };                 // { offerId, name, priceCents, days }: the owner's own list
  goals:      { monthlyTargetsCents: number[] };  // cents, one per milestone
  schedule:   { timeZone: string; quietHours: { start: string; end: string }; sendWindow: { start: string; end: string } };
  // The legal name is a section too, with its own reader and procedures, below
};
type PostalAddress = { street: string; town: string; postcode: string; country: string };
type SectionName = keyof SettingsSections;

/** Server API for other modules. A missing or invalid section returns its reason,
 *  never a silent default. */
export function readSettings<S extends SectionName>(db: AuthDatabase, section: S):
  Promise<{ ok: true; value: SettingsSections[S]; version: number }
        | { ok: false; reason: "NOT_SET" | "INVALID" }>;

/** `#/modules/foundation/legal`: only `pipeline` may import it (dependency-cruiser
 *  enforces), so it is never exported from index.ts. */
export function readLegalIdentity(db: AuthDatabase):
  Promise<{ ok: true; value: { legalName: string } } | { ok: false; reason: "NOT_SET" }>;
```

UI contract:

| Procedure | Input | Output | Errors |
|---|---|---|---|
| `settings.get` | — | per section `{ value \| null, version }`, and `isLegalNameSet` | — |
| `settings.update` | `{ section, patch, expectedVersion }` | `{ version }` | `CONFLICT`, `VALIDATION_FAILED` |
| `legal.get` | — | `{ legalName \| null, version }` | — |
| `legal.update` | `{ legalName, expectedVersion }` | `{ version }` | `CONFLICT`, `VALIDATION_FAILED` |

- A version is 0 before the first save. After a `CONFLICT` the screen asks `settings.get`
  again: an error carries no values.
- Events: `foundation.settings.updated`, `foundation.settings.conflict`,
  `foundation.settings.invalid`, with the section and version, never the values.
- An `openToAll` procedure's context has no access to `readSettings("company")` beyond the footer
  fields, and none to `readLegalIdentity`. A test renders every public route with a
  sentinel legal name stored and greps every response for it.

### C3. Jobs runtime

```ts
type JobOutcome =
  | { status: "done"; summary?: string }
  | { status: "skipped"; reason: string }              // nothing to do; not an error
  | { status: "retry"; afterSeconds: number; reason: string };

type JobContext = {
  runId: JobRunId;
  attempt: number;                 // 1-based
  isLastAttempt: boolean;
  idempotencyKey: string;
  db: AuthDatabase;
  signal: AbortSignal;             // aborted when its time is up
};

export function defineJob<P>(def: {
  title: string;                   // what the owner reads
  id: `${ModuleId}.${string}`;     // ModuleId = the 14 ids in CAPABILITY-MAP.md; e.g. "sources-places.import-month"
  payload: z.ZodType<P>;           // parsed before run(); a bad payload fails at once, no retries
  maxAttempts: number;             // 1–10
  timeoutSeconds: number;          // 1–600
  schedule?: { every: "hour" } | { every: "day", hour } | { every: "month", day, hour }; // UTC
  run: (payload: P, ctx: JobContext) => Promise<JobOutcome>;
}): JobDefinition<P>;

export function enqueue<P>(deps: JobsDeps, job: JobDefinition<P>, payload: P, opts: {
  idempotencyKey: string;          // from the intent, e.g. "audit:v1:lead:<leadId>:<auditVersion>"
  delaySeconds?: number;
}): Promise<{ ok: true; runId: JobRunId; isDuplicate: boolean }
  | { ok: false; reason: "IDEMPOTENCY_KEY_REUSED" }>; // same key, another payload
```

- Delivery is **at-least-once**; `run` must be safe to repeat. `enqueue` with a key that
  already has a run returns that run (`isDuplicate: true`), it never starts a second one.
- A throw counts as a failed attempt. After the last attempt the run is `failed`, the
  error is stored redacted (cut first, text up to the first quote), and a `job-failed`
  push goes out (deduped per job per hour; built with C5, in DN-23).
- `job_runs` row per run: `id, jobId, idempotencyKey, payloadHash, payload (ids; gone once done),
  status (queued|running|done|skipped|failed), attempt, dueAt, startedAt, endedAt, summary,
  errorCode, errorText, dismissedAt, createdAt`. Unique `(jobId, idempotencyKey)`.
- The row is the truth, a queue message only says that an attempt may start (ADR 0011). A run
  still `running` after 16 minutes has failed: `OUTCOME_UNKNOWN`, nobody knows whether it happened.
- One cron an hour starts what is due and picks up lost messages. Every night `foundation.clean-up`
  deletes runs older than 62 days, except each job's latest and failed ones not yet retried or
  dismissed; idempotency keys older than 30 days; codes, links and rate-limit counts that are over.
  The Jobs screen shows 14 days, with the same exceptions.
- So a key keeps a job from running twice for 62 days (a monthly job's slot is a key), and what a
  job claimed for 30. A job that may never repeat its work, such as a send, needs a note of its own.
- Logged: `job.run.started`, `.finished`, `.retrying`, `.failed`, `job.schedule.ticked`.

UI contract: `jobs.list({ only?: "needs-you" | "unfinished", jobId?, ...PageInput }) →
Page<JobRun>`, `jobs.get({ runId })`, `jobs.overview` (how many need the owner, how many aren't
finished, how long nothing will move, every job and when it runs next), `jobs.retry({ runId })` (only `failed` runs, from
their first attempt, same key; otherwise `CONFLICT`), `jobs.dismiss({ runId, isDismissed })`
(only `failed` runs too; `false` takes it back).

### C4. AI and spend control

```ts
export function defineAiTask<I, O>(task: {
  id: `${ModuleId}.${string}`;      // e.g. "outreach.draft-first-email"
  input: z.ZodType<I>;
  output: z.ZodType<O>;
  model: string;                    // OpenRouter id; changeable in settings per task
  instructions: string;             // what the model is and does
  prompt: (input: I) => {
    question: string;               // ours; too long for maxInputChars → INPUT_TOO_LARGE
    material?: string;              // strangers' words: cleaned, cut, marked as reading
  };
  maxInputChars: number;            // bounds the worst case
  maxOutputTokens: number;
  worstCaseCents: number;           // reserved before the call
}): AiTask<I, O>;

/** In a job: `deps` are its `db`, and the `ai` it is given. */
export function runAi<I, O>(
  deps, task: AiTask<I, O>, input: I, opts: { idempotencyKey: string; signal?: AbortSignal }
): Promise<
  | { ok: true; output: O; costCents: number }
  | { ok: false; reason: "SPEND_CAP_REACHED" | "INPUT_TOO_LARGE" | "INVALID_OUTPUT" | "UPSTREAM_FAILED"; costCents: number }
>;

/** Non-AI costs (browser runs, email sends, paid APIs) go through the same ledger. */
export function recordSpend(db, bill: {
  service: "openrouter" | "browser-run" | "email" | "neon" | "other";
  cents: number;                    // may be a fraction: a mail costs less than one
  idempotencyKey: string; note?: string;
}): Promise<void>;
```

- Why it works this way: ADR 0012. Flow: set `worstCaseCents` aside under a Postgres advisory lock
  → call, once → settle with the real cost from AI SDK step usage (also when the output fails its
  schema) → the difference is free again. A call whose outcome is **unknown** (timeout, crash)
  keeps its full reservation as spent until the job `foundation.reconcile-spend` compares it with
  OpenRouter's usage of this month; the hourly look starts it, once a day at most.
- The same `idempotencyKey` gives the same answer for a week, for nothing. While the first is on
  its way it throws `CONFLICT`; with another input, `IDEMPOTENCY_KEY_REUSED`. After a failure it
  is a new call.
- Input is cleaned of every `\p{Cf}` character except U+200C/U+200D before any model sees
  it (gotchas, prompt injection).
- Caps (section `spend` of the settings: `capCents`, `taskCapsCents`, `models`): one monthly cap
  over everything in the ledger, plus optional per-task caps, read field by field, fallback `$0`.
  Months are UTC's. Reaching it stops AI only; other bills are counted, never stopped.
- Logged, never with what was asked or answered: `ai.call.finished` (task, model, tokens, cost,
  outcome), `.replayed`, `.refused`; `spend.cap.reached`, `.unreadable`;
  `spend.reservation.exceeded`; `spend.month.reconciled` with the difference;
  `spend.month.unexplained`; `spend.cost.unrecorded`; `spend.bill.recorded`;
  `spend.hourly.failed`.

UI contract (DN-25): `spend.summary({ month? }) → { month, months[], asOf, capCents, version,
spentCents, unknownCents, heldCents, heldCalls, byService[], byTask[] }`. `spentCents` holds
`unknownCents` (counted as the most they could be) and not `heldCents`; `capCents` is the one of
now, whatever the month. A call held for longer than it may take counts as unknown.
`spend.setCap({ capCents, expectedVersion }) → { version }`, at most $1,000. At 80% of the cap
the hourly look starts `foundation.tell-cap-near`: one "system" notification a month.

### C5. Push notifications

```ts
type NotificationKind = "drafts-ready" | "reply-received" | "payment-received" | "job-failed" | "system";

/** In a job: `deps` are its `db`, and the `send` and `push` it is given. */
export function notify(deps, n: {
  kind: NotificationKind;
  title: string;              // ≤ 60 chars, no personal data of leads
  body: string;               // ≤ 140 chars
  url: `/${string}`;          // a page of the app (push/places.ts, tested against the route tree)
  dedupeKey: string;          // from what happened: "drafts-ready:2026-12-12"
}): Promise<{ ok: true; status: "sent" | "held-for-quiet-hours" | "muted" | "duplicate" | "no-device" }>;
```

- It goes to every device. When there are some and no push service takes it, `notify` throws and
  the job tries again. Two with the same key carry the same `tag`: sent twice, it shows once.
- An attempt that died between its claim and its end is not a "duplicate": the next one throws, and
  the run ends as failed, not as done.
- Quiet hours hold everything except `job-failed` and `payment-received` (`held_notifications`).
  When they end, the job `foundation.quiet-summary` tells it as one; if they were moved
  meanwhile, it waits for the new end. If it fails for good, the hourly look starts another as
  long as something is held, for two days.
- A run that failed for good starts `foundation.tell-job-failed`: of one job, one notification an
  hour. The hourly look catches up on failures of the last three hours. None when you saw it
  or started it again; and that telling fails isn't told.
- An expired subscription (push service answers 404/410) is deleted, never retried.
- Lead names and emails never go in a push payload (it passes through Google's push
  service); the payload says "3 replies", the app shows who.
- Logged, with the kind and never the text: `push.notification.sent`, `.held`, `.muted`,
  `.duplicate`, `.no-device`, `.unsent`, `.dropped`; `push.subscription.added`, `.removed`, `.restored`, `.expired`.

UI contract: `push.get({ endpoint? })` (the devices, which one is this, what is muted, the quiet
hours; no address ever comes back), `push.subscribe({ subscription, deviceLabel })`,
`push.remove({ id, isRemoved })` (undone within a day), `push.test({ id }) → { status: "sent" |
"expired" }`, `push.setMuted({ mutedKinds, expectedVersion })` (a section of the `settings`
table, version 0 = never chosen).

## Tech Stack

Default stack from `~/Projects/CLAUDE.md`. Exact versions are pinned when the project is
scaffolded and recorded in `package.json`; this list names choices, not versions.

- Cloudflare Workers, Void (framework mode, `voidPlugin()` before `tanstackStart()`)
- Vite+ (`vp`) on pnpm, Node 24, TypeScript 7
- React 19.3 + React Compiler (Rust port via `oxc-transform-react`, pinned exactly,
  `logDiagnostics` on, `panicThreshold: "all_errors"`)
- TanStack Start + Router, TanStack Query, TanStack Form, Zod v4
- Hono at `/api/*`, oRPC for the typed API
- Neon Postgres via Hyperdrive, Drizzle via `void/db`
- Better Auth (+ `@better-auth/passkey`, two-factor, captcha)
- Resend for the app's own mail (sign-in, reset)
- AI SDK + OpenRouter
- shadcn/ui + Tailwind v4 (restyled)
- Vitest (Node, browser mode, `@cloudflare/vitest-plugin` for Workers), Playwright,
  Chrome DevTools MCP, axe, Lighthouse

## Commands

```
Install:        pnpm install
Dev:            vp dev
Type/lint/fmt:  vp check
Fix format:     vp check --fix
Unit tests:     vp test run
DB tests:       pnpm test:db
E2E:            pnpm test:e2e
Build:          vp build
Preview build:  vp build && vp preview
DB migration:   void db generate   (then rename the file and its journal tag)
Migrate:        pnpm db:migrate
Owner setup:    pnpm owner:create   (one-time, prompts in a normal terminal)
Deploy:         void deploy --platform cloudflare --skip-migrations   (after Migrate)
```

## Project Structure

```
driftnet/
  CAPABILITY-MAP.md        → module index (approved)
  SPEC-<module>.md         → one spec per module
  private/                 → local only, git-ignored: intent, denylist, private notes
  docs/adr/                → architecture decisions
  tasks/                   → plan.md per module, todo tracking via wi
  work/                    → wi items
  src/
    routes/                → TanStack Start file routes (owner app)
    modules/<module-id>/   → each module's server code, schema, UI
      schema.ts            → Drizzle tables owned by the module
      api.ts               → oRPC procedures
      ui/                  → module screens and components
    lib/                   → shared pure helpers (no DB imports)
    components/ui/         → restyled shadcn primitives
    server.ts              → Worker entry (Hono + Start)
  db/schema/index.ts       → barrel re-exporting each module's schema
  crons/  queues/          → Void job entry points, thin: call module code
  public/                  → manifest, icons, _headers
  test/                    → cross-module tests (boundaries, compiler, privacy)
  e2e/                     → Playwright
```

Module boundary rule: a module imports another module only through that module's
`api.ts` or exported types; a test enforces it.

## Code Style

```ts
// src/modules/foundation/settings/read.ts
import { z } from "zod";

const OfferSchema = z.object({
  offerId: idSchema<"Offer">(),
  name: z.string().min(1).max(80),
  priceCents: z.object({ min: z.int().nonnegative(), max: z.int().nonnegative() }),
  days: z.object({ min: z.int().positive(), max: z.int().positive() }),
});
export type Offer = z.infer<typeof OfferSchema>;

/** Reads each offer on its own: one bad row is reported, never replaced by a default. */
export function readOffers(rows: readonly unknown[]): { offers: Offer[]; invalid: number } {
  const offers: Offer[] = [];
  let invalid = 0;
  for (const row of rows) {
    const parsed = OfferSchema.safeParse(row);
    if (parsed.success) offers.push(parsed.data);
    else invalid += 1;
  }
  return { offers, invalid };
}
```

- Plain functions and data first; classes only where a library needs them.
- Names say what a thing is in the owner's words (`draft`, `lead`, `proof page`), not
  technical filler (`manager`, `handler2`).
- Money in integer cents, times in UTC `timestamptz`, shown in the owner's time zone.
- Untrusted input parsed with Zod at the boundary; nothing unparsed reaches the DB or AI.
- No `finally`, no `??=` inside components (React Compiler limits).

## Testing Strategy

- **Unit (Vitest, Node):** settings parsing, redactor, spend-cap math, push payloads.
- **Workers (`@cloudflare/vitest-plugin`):** the Worker entry, headers, job wrapper,
  queue consumer failure path.
- **DB (against a Neon dev branch):** auth tables, settings, `job_runs`, spend
  reservation under concurrency, limited-role grants.
- **Browser (Vitest browser mode, app CSS loaded):** shell, tab bar, empty/error/offline
  states, axe in both themes with `incomplete` asserted empty.
- **E2E (Playwright):** sign in with password + TOTP, sign in with a virtual passkey
  authenticator, install criteria met (manifest + SW), offline read of a cached screen,
  push subscription saved, sign out on another device.
- **Compiler:** every `src/**/*.tsx` passes `oxc-transform-react` with `all_errors`.
- **Real device check:** on the Xiaomi 17 Ultra: install, passkey sign-in, push
  notification tap, safe areas, dark mode, 120 Hz scroll. Screenshots saved to the PR.
- **Lighthouse (mobile, from a live preview):** Performance ≥ 95, Accessibility 100,
  Best Practices 100, PWA installable.
- Coverage target: every rule in this spec has at least one test that fails without it.

## Boundaries

- **Always:** run `vp check`, `vp test run` and the changed DB/e2e suites before a commit;
  pin new dependencies exactly; check Context7 docs before using a library API; add to
  `~/Projects/gotchas.md` when something bites; reference the wi id in commits.
- **Ask first:** adding a paid service; changing the DB schema of another module; changing
  the domain layout; anything that sends email or push to anyone but the owner.
- **Never:** commit secrets or `.env`; show the legal name on any public surface; read or
  touch `~/Projects/undertow`; bypass the spend cap; turn off a failing test to get green.

## Success Criteria

1. The owner installs Driftnet on the Xiaomi 17 Ultra and on desktop Chrome; it opens
   standalone with its own icon and splash.
2. Passkey sign-in works on both devices; password sign-in requires TOTP; sign-up is
   closed (a sign-up request answers 403).
3. A test job's failure produces a `job_runs` "failed" row and a push notification whose
   tap opens the job's screen.
4. Settings save and read back through the typed API; the legal name never appears in any
   response of a public route (tested).
5. 20 parallel AI calls against a $0.01 remaining cap: none passes it (DB test).
6. Airplane mode after one visit: Today and Leads screens show cached data with an
   offline banner; a write shows "needs a connection".
7. axe: zero violations and zero incomplete on every foundation screen, both themes.
8. Lighthouse mobile on the live preview: Performance ≥ 95, Accessibility 100.
9. Monthly running cost of foundation alone, idle: Neon under $5 on top of the $5 Workers
   plan (compute asleep most hours, checked on Neon's hourly `compute_unit_seconds`).
10. Boundary checks (dependency-cruiser, plus the procedure-kind test) pass and each fails on
    a planted violation: a cross-module internal
    import, a wrong-direction import, a procedure that starts with neither `ownerOnly` nor
    `openToAll`, and an import of `readLegalIdentity` outside `pipeline`.
11. Idempotency (DB tests): two concurrent `enqueue` calls with one key start one run;
    same key + different payload answers `IDEMPOTENCY_KEY_REUSED`; a replay returns the
    stored result.
12. Every oRPC error code in C0 maps to its HTTP status (handler test), and no response
    body contains a stack trace, SQL or a lead's personal data.

## Out of Scope (Deferred)

- Any lead, audit, outreach or deal screen content: owned by later modules.
- Native Android app (the PWA covers it).
- Multi-user, roles, teams: out of V1 by intent.
- Data export/delete UI: the table list exists; the screen comes with `pipeline`.

## Open Questions

1. ~~Owner app domain~~ Answered: `app.runtimedrift.dev`.
2. ~~Design direction~~ Answered: its own look, Apple Liquid Glass spirit with its own
   flair (see Scope §3).
3. ~~Neon region~~ Answered: `aws-us-east-1`.

No open questions left.
