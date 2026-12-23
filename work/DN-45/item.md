---
id: DN-45
title: The edit sheet's reduced motion test failed once on GitHub
phase: backlog
priority: low
origin: DN-14
created: 2026-12-23T14:31:05Z
updated: 2026-12-23T14:31:05Z
---

`src/components/ui/drawer.browser.test.tsx`, "under reduced motion it fades and nothing moves", failed
once in CI run 51354643986 (2026-12-23, job browser 1) and passed in the same job run again. The change
under test didn't touch the sheet, and the branch on top of it passed at the same time.

It found no transition while the sheet arrived, none while it left, and the sheet gone from the page
already (its box at 0, 0). The test looks two frames after each key, so a machine that stands still for
as long as the fade takes misses it. That is a guess: not reproduced.

## Acceptance criteria
- [ ] On a second failure: reproduced (a busy processor), and the cause known.
- [ ] The test catches the fade without depending on how fast the machine is (its events, or a paused
      clock), and still fails when the sheet moves or doesn't fade. Its assertions stay.
