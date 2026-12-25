### 2026-12-25T08:23:12Z
Created.

### 2026-12-25T10:12:16Z
Cause: with the next tab's code not there yet, the page goes back to its place first and only then asks the router for that tab. A tap in those 0.3 s changed the address, but the old page was still on the screen, so the swipe asked anyway and won. Now it looks at the address too. Unit and e2e test, both red before.

### 2026-12-25T10:12:16Z
phase: backlog -> review

### 2026-12-25T10:22:36Z
phase: review -> done
