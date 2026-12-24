# ADR 0009: Passkeys ask the browser themselves, and "it's you" is a new sign-in

Status: accepted (DN-18, 2026-12-24)

## Context

The owner signs in with a fingerprint on a phone and a laptop. Better Auth's passkey plugin does
the server's part. Three things were open: who talks to the browser, how a sensitive change (add or
remove a passkey) knows that it is still the owner, and who remembers how you signed in last.

## Options

**The browser's part**

1. Better Auth's client with its passkey plugin. Adds its own store and fetch to the sign-in page,
   which is 2 kB below our limit, and hides why a prompt ended.
2. `@simplewebauthn/browser` (what that client uses) and our own calls. **Chosen.** The reasons stay
   readable, the abort signal is ours, and it loads only when a passkey is wanted.

**A sensitive change on a sign-in older than 15 minutes** (contract gap 7, `docs/design/screens.md`)

1. A flag on the session, "shown again at". A second way to prove who you are, all ours to get right.
2. A sign-in with the passkey, there and then. **Chosen.** It is the same path as always, with the
   same limits and log lines. It makes a new session and ends this browser's old one, so nothing
   has to be made fresh. Without a passkey here you sign in again on the sign-in page.

**"Last signed in with your passkey"**

1. Better Auth's last-login-method plugin: a cookie that goes with every request.
2. This browser's `localStorage` (`device-memory.ts`). **Chosen.** Only the page reads it, it holds
   no secret, and losing it changes no more than a line of text and one offer.

## Consequences

- One queue in `ui/passkey.ts` keeps two prompts from mixing up their challenges: a browser has one
  challenge at a time (it sits in a cookie).
- Anybody may ask for a passkey's challenge, and its cookie is signed the same way as the others.
  So each of our cookies has a shape of its own (`auth/cookie.ts`), checked before the database is
  asked: one can't be sent as another. Sessions carry the mark `session-` for that, and everyone
  signs in once more after this change.
- Each challenge is a row in the database. A new one clears those that are over: Better Auth does
  that only after a password.
- Removing a lost phone's passkey doesn't sign that phone out: the devices card does (DN-19).
- `@simplewebauthn/browser` must stay the version the plugin's server side expects.
