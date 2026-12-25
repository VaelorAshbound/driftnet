---
id: DN-36
title: Escape in a toast also closes the sheet behind it
phase: backlog
priority: medium
origin: DN-13
created: 2026-12-22T09:39:24Z
updated: 2026-12-22T09:39:24Z
---

Found by the review of PR #67 (DN-13 T9), run on that branch; it looks older than the
branch, because neither Base UI's Escape handling nor our use of it changed there.

With a sheet open and focus inside a toast (F6), Escape closes the toast and the sheet
behind it, so unsaved edits in the sheet are lost.

## Acceptance

- [x] Checked on main first: does it happen there too?
- [x] Escape inside a toast closes only that toast; the open sheet or dialog stays, with
      what was typed in it.
- [x] A second Escape, with focus back in the sheet, closes the sheet as before.
- [x] A browser test for a sheet and one for a dialog, each failing first.
