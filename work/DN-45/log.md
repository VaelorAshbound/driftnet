### 2026-12-23T14:31:05Z
Created.

### 2026-12-24T09:36:02Z
phase: backlog -> ship

### 2026-12-24T09:36:02Z
Second failure of the same kind (the confirmation dialog, CI run 51550146069), so fixed with DN-48 in PR #122. Cause known: a 150 ms transition is over before the test looks two frames later; a 200 ms stall after the key gives CI's failure word for word. `started()` in test/browser/harness.ts catches a transition as it starts, however slow the machine. The assertions stayed. Proof that it still sees a mistake: with the reduced motion classes taken out of the sheet, both tests fail.

### 2026-12-24T10:38:07Z
The first version of the fix still read the sheet's place after it could be gone. `started()` now reads it as it happens: with a 400 ms stall after the key (the exit takes 200) the test passes, and still fails when the sheet slides.

### 2026-12-24T12:39:19Z
Merged with #122.

### 2026-12-24T12:39:19Z
phase: ship -> done
