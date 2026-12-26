# ADR 0017: The leads come with the page, after the database said yes

Status: proposed (DN-98, 2026-12-26)

## Context

Our pages hold no data (ADR 0008): the page comes, then its code, then the code of the list, then
the list. On a phone's first visit those four go one after the other. Lighthouse gives `/leads` 76,
and 88 compressed as the live site serves it; every other page has to reach 95. A return visit is
drawn after about a second, because the service worker has the code already.

The owner chose both (2026-12-26): test the return visit, and make the first one fast as well.

What any solution must keep:

- Data needs the session looked up in the database, not only our signature on the cookie (ADR
  0008). Signing out on another device counts at once.
- The database sleeps and takes about half a second to wake up. The frame doesn't wait for it.
- Without a connection the app shows pages without data and keeps answers apart from them (ADR
  0013). No kept page may hold a lead.

## Options

1. **Leave it, and measure the return visit only.** The first visit after every new version stays
   slow, and CI would not notice when it gets slower still.
2. **The list as a normal part of the page's code.** Tried: 195 kB of the 160 allowed, and 88.
3. **Wait for the leads, then send the page.** One trip, but an empty screen while the database
   wakes up, and no page at all when it is down.
4. **Send the frame at once and the leads after it, in the same answer.** React and TanStack
   Router stream what a loader didn't wait for.
5. **Wait a short moment for the leads, then do as in 4.** An awake database answers within it, and
   the leads are in the first piece of the page. **Chosen.**

Measured on the built Worker, Lighthouse mobile, compressed while it streams as Cloudflare does,
25 made-up leads, two runs each; the return visit on slow 4G with a 4x slower processor:

| | Score | Largest text, first visit | Return visit |
|---|---|---|---|
| 1, today | 88, 88 | 3.8 s, 3.9 s | 1.0 s, 1.1 s |
| 4 | 91, 91 | 3.5 s, 3.5 s | 0.3 s |
| 5 | 100, 100 | 0.9 s, 0.9 s | 0.3 s |

The test database is never asleep and stands beside the server. With one that sleeps, 5 is 4.

## Decision

- The loader of `/leads` reads the first page of the list and the counts, on the server only, and
  waits for them for at most 150 ms. In the browser it does nothing: going to the tab asks the API
  as before, so there is no second door to the data (no server function, no new address).
- **Who gets them.** Only a request whose session the database knows, by the same `readSession` as
  every call (ADR 0008). It doesn't renew the session: a cookie can't be sent once the page is on
  its way, and a session that is renewed without its cookie ends after 7 days for the owner. The
  screen's own `session.current` renews it, as today.
- **No session, or the leads don't come:** the page is as it is today, and the list asks for them
  itself. The failure is logged with the request's id and nothing of a lead. Our server gives up
  after 4 s. The page does after 5 s, for a connection that broke in between: nothing else would
  tell it.
- **Only at the start.** The router shows what the page brought once more when you come back to the
  list. By then it is old, and the list takes it only before it has asked for anything itself. When
  the page is older than 30 s by then, the list shows them and asks as well.
- **Never kept.** Only a page that somebody opens gets them (`Sec-Fetch-Mode: navigate`, which no
  script and no service worker can say of its own request; not a page inside another one, and not
  one fetched before a tap), so the pages the worker asks for to keep come without. And a page that has some, or may get some, says so in the header
  `x-holds-data`, and the worker keeps no such page: two locks, so that one mistake isn't enough.
  `no-store` is for every other cache, and the Worker's entry sets it on such a page whatever its
  route says.
- **Nothing shared.** The list's store is one for the whole browser. On the server it would be one
  for all requests, so there the leads go by the loader's data only, never into the store.

## Consequences

- The first screen of leads is in the page's HTML, in the browser's memory while the tab is open.
  Whoever can read that can read the screen.
- A page with leads isn't "empty" any more, so a mistake in `/leads` can now show data. Tests hold
  it: signed out, signed out on another device, a wrong signature, the worker's own request.
- What the page says must be the same on our server and on the device, or React draws it again: a
  day is written in UTC in both.
- The leads are there to read before the page's code runs: on a first visit over a slow
  connection a second or two. A small script in the page keeps the buttons tapped meanwhile, and
  the list taps them again, each once and one after the other, when it is ready
  (`src/lib/early-taps.ts`). Leave before that, and none is tapped. Keys (j, s) in that moment do
  nothing.
- Each opening of `/leads` wakes the database a moment earlier than before, and not more often.
- 150 ms is the longest that a sleeping database can hold the frame back.
- Another screen that wants the same makes it the same way, and only with a measurement. A tab's
  screen is also drawn outside its route (ADR 0005), so it takes the data with
  `useMatch({ shouldThrow: false })`, and shows itself without.
