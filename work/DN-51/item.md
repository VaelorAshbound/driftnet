---
id: DN-51
title: "Signed out while something is typed: stay on the page"
phase: backlog
priority: low
origin: DN-22
created: 2026-12-24T23:18:45Z
updated: 2026-12-24T23:18:45Z
---

You come back to the window with something typed in Settings, and the sign-in has ended:
`session-watch.ts` leaves for the sign-in page. Only the browser asks before it goes, and not
every browser does. A save already stays on the page and says so (DN-22); this way out should
too, wherever something is typed.

## Acceptance criteria
- [x] Something typed, signed out elsewhere, back to the window: the text is still there, and a
      link opens the sign-in page in a new tab
- [x] Nothing typed: straight to the sign-in page, as now
