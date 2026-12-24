### 2026-12-23T14:31:05Z
Created.

### 2026-12-24T09:36:02Z
phase: backlog -> ship

### 2026-12-24T09:36:02Z
Second failure of the same kind (the confirmation dialog, CI run 51550146069), so fixed with DN-48 in PR #122. Cause known: a 150 ms transition is over before the test looks two frames later; a 200 ms stall after the key gives CI's failure word for word. `started()` in test/browser/harness.ts catches a transition as it starts, however slow the machine. The assertions stayed. Proof that it still sees a mistake: with the reduced motion classes taken out of the sheet, both tests fail.
