# ADR 0008: A page needs our signature on the cookie, data needs the database

Status: accepted (DN-17, 2026-12-24)

## Context

From DN-17 on the app is for its owner only. Every call for data already looks the session up in
the database (SPEC-foundation C1), so signing out counts at once. This is about the pages around
that data: the frame, the tabs, the empty screens. They hold nothing private, and their code is
public. Still, a stranger should meet the sign-in page and nothing else.

The database sleeps after five minutes without work and takes about half a second to wake up. The
owner opens the app a few times a day, so nearly every opening would find it asleep.

## Options

1. **Look the session up for every page.** Exact, but each opening of the app waits for the
   database before anything shows, and no page shows at all while the database is down.
2. **Look whether there is a cookie.** What Better Auth's docs suggest for a redirect. No wait, but
   anyone can write a cookie with that name.
3. **Check the cookie's signature.** Chosen. Better Auth signs the session's token with the
   Worker's secret; checking that takes no database. Only a browser that finished a sign-in has
   one.
4. **In the router** (`beforeLoad` of `/_app`). A new route outside `/_app` would be open until
   someone noticed, and an unknown address shows the frame without passing there.

## Decision

- The Worker's entry (`src/server/entry.ts`) lets a request reach a page only with a cookie we
  signed. Any other gets a 303 to `/sign-in?next=<address>`: every method, addresses that don't
  exist too. What a page or the service worker asks for by itself (the browser says so) gets
  an empty 401 instead, or a missing script would be the sign-in page. Open are `/sign-in` itself,
  `/api/*`, where each route decides, and the static files, which Cloudflare serves before the
  Worker.
- After signing in you go where you wanted. `next` is anyone's to write, so only an address on our
  own site counts (`src/lib/sign-in-page.ts`).
- A screen inside the app's frame (`_app.tsx`) then asks `session.current`, which asks the
  database, and again when you come back to it after five minutes or more. When the answer is no,
  it goes to the sign-in page, which says why. Anything else than yes or no (no connection, a
  database that is down) changes nothing.

## Consequences

- A session that was signed out from another device still opens the frame, for the moment until the
  page has asked. It never gets data.
- So no page may put data into its HTML on the strength of the cookie. The first server function
  that reads any needs C1's `ownerMiddleware`, which asks the database. (Since DN-98 the page
  `/leads` has some, after asking the database itself: ADR 0017.)
- A new secret signs everyone out, and without a secret nobody gets in.
- Whoever isn't signed in sees one page, so the checks of the live app (`pnpm live-check`,
  `a11y:live`, `lighthouse:live`) look at that one; the others are checked on the build.
