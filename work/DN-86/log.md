### 2026-12-26T00:37:27Z
Created.

### 2026-12-26T00:50:48Z
Cause: the address changes before the tab's screen is there; a swipe that starts in between is on the page that is about to go, and does nothing (by design, swipe.ts onMove). The test waited for the address only. It now waits for the screen; proven with the screen's code 200 ms late (10/10). Same PR: DN-85 (fixed clock) and test/db/leads.test.ts, whose session setting leaked over Neon's pooler and made app-role.test.ts red once on main: now set local in each transaction, run over the pooler before (red) and after (21/21).
