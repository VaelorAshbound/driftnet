# ADR 0001: How the Worker sends Web Push

Status: accepted for the spike (DN-9, 2026-12-13); the phone test is pending
(see "Proof")

## Context

SPEC-foundation C5 sends the owner push notifications: drafts ready, replies,
payments, failed jobs. The sender is the Cloudflare Worker. A Web Push message
needs two pieces of cryptography, both on WebCrypto in a Worker:

- **RFC 8291** (`aes128gcm`): the payload is encrypted to the browser's key,
  so the push service (Google's FCM for Chrome) carries it without reading it.
- **RFC 8292** (VAPID): an ES256 JWT signed by our key proves to the push
  service that the message comes from the server the subscription was made
  for.

The phone runs Driftnet as a Chrome WebAPK (DN-10), so messages go through FCM.

## Options (checked 2026-12-13)

1. **`@block65/webcrypto-web-push` 2.0.0** (2026-09-03, MIT, npm provenance,
   two maintainers, one dependency: `uint8array-extras` 1.6.0, which has none).
   WebCrypto only. Encrypts with `aes128gcm`, sends the RFC 8292
   `vapid t=…, k=…` header, signs JWTs valid for 12 hours, and pads every
   payload to the maximum size. Its default TTL is 60 seconds, so we always
   pass one.
2. **`@pushforge/builder` 2.0.5.** Zero dependencies and popular, but its code
   sends the legacy `aesgcm` encoding (`Encryption` and `Crypto-Key`
   headers), not RFC 8291's `aes128gcm`, although its docs say otherwise.
   Chrome still accepts `aesgcm`, but it is the obsolete draft.
3. **`web-push` 4.0.0.** The reference library for Node. It signs through
   `jws` and `asn1.js`, which fail on Workers (web-push issue 718).
4. **Our own RFC 8291 and RFC 8292 code** (about 120 lines on WebCrypto). No
   dependency, but cryptography we would own and get subtly wrong.

## Decision

Option 1, pinned exactly in the pnpm catalog. `sendPush`
(`src/modules/foundation/push/send.ts`) wraps it:

- **Only known push services.** The Worker fetches whatever endpoint the
  browser gave, so `isPushEndpoint` allows only `https` URLs on FCM, Mozilla,
  Apple and Windows push hosts, on the default port, with no credentials.
  Anything else throws before any fetch.
- **Outcomes are values:** `sent` (2xx), `expired` (404 or 410: delete the
  subscription, never retry; RFC 8030 §7.3), `rejected` (anything else).
- **Logs** `foundation.push.sent|expired|rejected` with the push host and
  status. Never the endpoint path, which identifies the subscription. Workers
  tracing (`void.config.ts`, sampling 1) still stores every outbound URL, so
  the full endpoint is in each send's trace span, readable only in the
  Cloudflare account; it can't deliver without the VAPID private key.
  **Decided in DN-23: that stays so.** Sampling is one number for the whole
  Worker, so leaving push out would cost the traces of everything else. Who
  can read them can already deploy a Worker that reads the subscriptions
  from the database.
- **Time:** a push service that doesn't answer within 10 seconds counts as
  not having taken the message (DN-23).
- **Tests** decrypt the posted body with an RFC 8291 decoder written from the
  RFC, not the library's code, and verify the JWT's signature and claims.
  Option 4 stays the fallback if the library ever fails on the phone.

### Keys

- The public key is `VAPID_PUBLIC_KEY` in `src/lib/vapid.ts`; browsers get it
  as `applicationServerKey`. The subject is `https://app.runtimedrift.dev`, a
  URL, so no email address goes into every message.
- The private key is the Worker secret `VAPID_PRIVATE_KEY`. It was made once
  with `node scripts/vapid-keys.ts`, which writes it to the git-ignored
  `private/vapid-private-key` without printing it. To upload it, the owner
  approves and runs:

  ```sh
  pnpm exec void secret put VAPID_PRIVATE_KEY < private/vapid-private-key
  ```

  Then the local file can be deleted.
- **A new key pair voids every subscription:** the browser must subscribe
  again. Rotate only when the private key may have leaked.

### Privacy

The payload passes through Google. SPEC-foundation C5 keeps lead names and
emails out of it ("3 replies"; the app shows who), and the library pads
every message to the same size, so the length reveals nothing either.

## The spike (DN-9, until F20)

Sign-in doesn't exist yet (DN-17), so the spike stays owner-only without it.
It stores nothing on the server:

1. The phone page `/spike/push` subscribes and shows the subscription,
   with Share and Copy, to send to the laptop. The owner saves it as
   `private/push-subscription.json`.
2. `pnpm push:spike` posts it to `POST /api/spike/push` with the
   `PUSH_SPIKE_TOKEN` secret in the `x-push-spike-token` header (the same
   owner-token rule as `/api/health/db`: without it, the API's 404),
   behind a rate limit of 10 a minute per IP that runs first.
3. The Worker sends one fixed message (TTL 10 minutes, urgency high) whose
   tap opens `/spike/push?from=push`.

The token is created and uploaded without being shown:

```sh
T=$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("base64url"))')
printf %s "$T" | pnpm exec void secret put PUSH_SPIKE_TOKEN
printf 'PUSH_SPIKE_TOKEN=%s\n' "$T" >> .env
```

F20 (DN-23) replaces the spike route with signed-in subscribe, stored
subscriptions and `notify()`. Then the route, the script and the token go.

The service worker (`src/sw.ts`, `src/sw-push.ts`) shows every push, with
a fallback text for one it can't read (Chrome requires a notification per
push), and on a tap focuses the open window and moves it to the message's
in-app path, or opens one. Its CSP allows same-origin images for the icon
and badge (`img-src 'self'`, CONSTRAINTS.md W1).

## Proof

Not done yet: a message sent by the live Worker arrives on the phone and its
tap opens the deep link. It waits for the DN-32 hardening, which must land
before the next deploy. The phone test, after that deploy:

1. Open Driftnet once after the deploy and wait about 10 s: that visit
   starts the update, and the new worker downloads, then waits while the
   old one is in charge. A push now would reach the old one (no `push`
   listener, so Chrome's generic notification); `/spike/push` says so while
   a new version is installing or waiting. Close Driftnet from recent apps,
   then open it from its icon: the new worker is in charge.
2. Open `/spike/push`, tap Enable, allow notifications, share the
   subscription to the laptop and save it.
3. Lock the phone, run `pnpm push:spike`: the notification shows the app
   icon, the monochrome badge and the fixed text.
4. Tap it: Driftnet opens on `/spike/push?from=push`, which says the tap
   worked.
5. Again with a Chrome tab of the app open as well: note which one the tap
   brings up (a tap picks the most recently used window, and a tab counts).

## Consequences

- One small runtime dependency in the Worker bundle. Its releases carry npm
  provenance; it is reviewed on every version bump like any other.
- Push only works where the browser keeps a push connection. On HyperOS,
  battery settings ("Pause app activity if unused", background limits) can
  hold or drop messages; F20 checks them on the phone.
