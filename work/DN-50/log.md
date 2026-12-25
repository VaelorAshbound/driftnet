### 2026-12-24T11:13:23Z
Created.

### 2026-12-25T12:57:37Z
Chosen for the owner (they said: do all, on your own): the code of the two tabs beside this one is fetched once the page is at rest. The other way, the page waiting under the finger, contradicts a test on main. It showed a side effect: a window left behind by an update had relied on a missing file to get the new version (e2e/update.spec.ts failed). It now loads the new version at its next screen on purpose: catchUp in update.ts. First swipe: no bare wallpaper in any frame, also 6 times slowed down; both tests failed first.

### 2026-12-25T13:03:53Z
Reviewed by a separate agent: one finding, fixed. A window left behind asked twice whether to leave, and staying the second time lost the text; it also added a step back. It now loads the page in place of the router's own entry, without a second question. e2e/update.spec.ts: both cases, twice each.

### 2026-12-25T13:22:44Z
Found by repeating the test: the router also reloads by itself for a missing file, and that asked again. The forms now know when the page is being replaced (ui/leaving.ts): 12 of 12 repeats pass.

### 2026-12-25T13:50:50Z
Second review: a page stopped on its way out asks again after ten seconds.

### 2026-12-25T14:49:37Z
phase: backlog -> done

### 2026-12-25T14:49:37Z
Merged 2026-12-25, all checks green on the pull request and on main. Not live yet: waits for the next deploy.
