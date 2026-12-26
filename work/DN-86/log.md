### 2026-12-26T00:37:27Z
Created.

### 2026-12-26T00:50:48Z
Cause: the address changes before the tab's screen is there; a swipe that starts in between is on the page that is about to go, and does nothing (by design, swipe.ts onMove). The test waited for the address only. It now waits for the screen; proven with the screen's code 200 ms late (10/10). Same PR: DN-85 (fixed clock) and test/db/leads.test.ts, whose session setting leaked over Neon's pooler and made app-role.test.ts red once on main: now set local in each transaction, run over the pooler before (red) and after (21/21).

### 2026-12-26T00:58:29Z
Review round 1: approve; its point taken: 'flick after flick' made the same mistake. 50 of 50 pass on a browser slowed down 4 times (setCPUThrottlingRate), the three changed tests 30 of 30 at full speed. A real finger loses one swipe only when the new screen arrives while it moves: by design, and tested in swipe.test.ts.

### 2026-12-26T00:58:29Z
phase: backlog -> done
