---
id: DN-50
title: "The first swipe to a tab: no bare wallpaper while its code starts"
phase: backlog
priority: low
origin: DN-49
created: 2026-12-24T11:13:23Z
updated: 2026-12-24T11:13:23Z
---

The first swipe to a tab after opening the app can start before that tab's code has (25 ms after
the touch on a laptop, about 60 ms with the processor 6 times slower). Until then the page follows
the finger over bare wallpaper, as designed in docs/adr/0005.

Two ways out, both a change of design: the page waits under the finger until the tab is there, or
the code of the two tabs beside this one is fetched when the app has nothing to do (docs/adr/0002
says why it isn't fetched as the app starts).

## Acceptance

- [x] The owner picks one, or leaves it (left to me, 2026-12-25: see the log).
- [x] The first swipe after opening the app shows no bare wallpaper, also 6 times slowed down.
