---
id: DN-49
title: The first swipe to a tab can show an empty gap for a moment
phase: done
priority: high
origin: DN-48
created: 2026-12-24T11:08:05Z
updated: 2026-12-24T12:39:19Z
---

On the first swipe to a tab the space beside the page opened before React had drawn the tab in it:
one frame of bare wallpaper, or two with the processor slowed down 10 times. Found through
`e2e/swipe.spec.ts` ("the next tab is never missing …"), which failed twice on GitHub because it
saw "Leads+nothing" (pull request #111, and a trial for DN-48).

The same words can also come from a tab whose code is still starting (25 to 60 ms after the first
touch). There the page follows the finger over bare wallpaper by design (docs/adr/0005): DN-50.

## Acceptance

- [x] The tab is on the page before its space opens (`tab-swipe.browser.test.tsx`, failed first).
- [x] With its code here no frame shows an empty space, also with the processor 10 times slower.
- [x] The end-to-end test films only once the code is here, so it can't fail by chance on that.
