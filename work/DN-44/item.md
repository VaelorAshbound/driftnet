---
id: DN-44
title: "Screen reader: small things left from the TalkBack run"
phase: done
priority: low
origin: DN-14
created: 2026-12-23T13:15:23Z
updated: 2026-12-25T21:04:44Z
---

Left over from the run with TalkBack (DN-14 T8, 2026-12-23: Android 16, Chrome 133, the live app).

1. After the last tab there is an empty stop, "Notifications, region": the toasts' box, there also
   without a toast.
2. On a tab with only text (Leads, and by its build Approve, Inbox and Deals) Chrome 133 says the
   name and skips the text: a focusable `<main>` without a link or button in it counts as one piece.
   Chrome changed that rule between 149 and 151 (read in its source, not heard), and stable is 159.
   It also ends by itself with the first link or button on the screen.
3. In More, "Proof pages" and "Coming" are two stops, not one.

Not heard in that run: the update toast (how often it is said, how many swipes to Update, where focus
lands after Update and Close), the result of Enable on `/spike/push`, the top bar coming back when
the arrow gets focus after scrolling, and the tabs Approve, Inbox and Deals themselves.

From the audit at DN-14 T9 (2026-12-23): Refresh failing a second time, while "Couldn't refresh. Are
you online?" still shows, changes nothing in the live region (measured). A screen reader then
probably says "Refreshing…" and nothing after it, and on the screen nothing happens either
(`src/modules/foundation/ui/update.ts`, `refresh`: the same toast id again).

## Acceptance criteria
- [x] A second failed Refresh is said, and seen (DN-46).
- [x] No empty stop after the tabs while there is no toast.
- [x] "Proof pages, coming" is one stop.
- [x] Leads heard once with TalkBack and a Chrome of 151 or later: name, heading and text
      (Chromium 159 in an Android emulator, 2026-12-25).
- [x] The parts not heard are heard once, and what is wrong is fixed (nothing was wrong).
