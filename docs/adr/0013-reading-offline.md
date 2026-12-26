# ADR 0013: Reading offline: the worker keeps empty pages and the last answers

Status: accepted (DN-26, 2026-12-25)

## Context

Without a connection the app must open and show what it showed the last time, and change nothing
(SPEC-foundation, F23). ADR 0002 set the rules: page loads go to the network first, so a fix
always reaches the phone, and an emergency deploy clears everything. Our pages hold no personal
data: each screen asks for it, with POST calls to `/api/rpc`. (Since DN-98 `/leads` brings some when
somebody opens it. The worker keeps no such page: ADR 0017.)

## Options

1. **TanStack Query's persistence, in IndexedDB.** The screens don't use Query: they have stores of
   their own. It would also be a second place to clear, next to the worker's caches.
2. **The worker caches `/api/rpc` by itself.** A Cache holds no POST, and `/api/*` skips the worker
   on purpose (ADR 0002).
3. **The page hands the worker what to keep, by message.** All of it is in one cache, the build's
   own precache. **Chosen.**

## How

- **Pages.** Once the app runs, the page names the app's screens and where it is. The worker
  fetches each one once a day and keeps it with its own CSP header. It must be a 200, not
  redirected, and of the page's own build. The pages open to anyone (sign-in, links in mails) are
  never kept. When a newer worker waits, it stops after the page it is at: the browser lets the
  new one, the emergency one too, take over only when this one has nothing left to do (DN-60).
- **Answers.** Every call passes through `ui/kept.ts`. Those on a list of six read procedures are
  kept as they came; when the call can't reach us, the screen gets the kept one.
- **Never kept:** the legal name, the account, the list of sign-ins. The list names what may be
  kept, so a new procedure is out until somebody puts it in.
  The page's list of devices that get notifications is kept, with their names. The secret address
  of this browser's own isn't: what was asked is stored as a hash.
- **When it goes:** when you sign out and on any 401, before the page leaves; on the sign-in page
  once more; after 7 days, the next time the app runs; with each new version; and with an emergency
  deploy.
- **A change ends what was known before it.** From the moment it is sent, no answer from before is
  used on that page, nor one that was still on its way, whatever comes of the change. Else the look
  after a conflict could come from the device, match what was typed, and be taken for "saved".
- The worker does one thing after the other: a cache promises nothing about two at once.
- **Page loads pass the worker only when the device says it is offline.** With a connection the
  browser gets them itself, so nothing can hold back a fix, and `Clear-Site-Data` works as before.
  Offline the worker still asks the network first, as `navigator.onLine` can be wrong. If an
  emergency page comes that way, the worker deletes every cache and removes itself.
- **A page that isn't kept** gets a small page made by the worker, with a style and no script.
- **Writes** are never kept or queued. Their buttons are off and say why.

## Consequences

- A kept page reuses its nonce. It is byte for byte what our server sent, and offline nothing new
  enters it (ADR 0002). `no-store` stays for every other cache.
- A script that got into the page could write into this cache. That was so before; the way out is
  the same, and no kept page is used while there is a connection.
- Anyone who can open the unlocked phone can read the last answers for up to 7 days without a
  connection, also after a sign-out from another device: this one can't hear of it.
- **Known limit:** Wi-Fi without internet counts as "online". An open app then shows what was kept
  and says "Driftnet doesn't answer", but opening it shows the browser's own error page. The fix
  would be to let every page load pass the worker, which a test forbids today
  (`e2e/service-worker.spec.ts`).
- **Known limit:** after a change, that part (after any setting, Notifications too) is kept again
  only once it is read again. Save, lose the connection and close the app before that, and the
  screen says that it didn't load.
- **Known limit:** a server that takes a call and never answers isn't "no connection". The screen
  waits up to 30 seconds, as before (the database may be asleep), then says that it didn't load.
- Opening the app offline is reported once it is back online: `client.error.reported`, kind
  `serviceworker`. The task called these `sw.*`; one path and one event name is easier to search.
