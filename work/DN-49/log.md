### 2026-12-24T11:08:05Z
Created.

### 2026-12-24T11:13:23Z
Cause: `setTab` in a touchmove is drawn with React's next render, after swipe.ts has opened the layer. Now `flushSync`. Measured on the built app, code already here: before, an empty frame in 12 of 12 swipes (1 frame at full speed, 1 to 2 at a tenth); after, none in 12.

### 2026-12-24T11:13:23Z
phase: backlog -> ship

### 2026-12-24T11:16:18Z
Verified: swipe.spec.ts 18 of 18 in both projects; its two film tests 24 of 24 with four browsers at once; check:task passed (1,535 tests, changed lines 100%).

### 2026-12-24T12:39:19Z
Merged; CI on main (e4dadaf) green.

### 2026-12-24T12:39:19Z
phase: ship -> done
