### 2026-12-12T12:45:58Z
Created.

### 2026-12-25T03:49:19Z
Design (ADR 0013): pages and the last answers of six read procedures are kept in the build's own precache, by the worker; wiped on sign-out, gone with each version; never kept: legal name, account, devices. Bar in the screen's column (Alert), one live region in the frame.

### 2026-12-25T04:02:22Z
phase: backlog -> build

### 2026-12-25T04:15:34Z
Built. check:task 0 (3130 tests, changed lines 97.8%); e2e green on chromium: offline, service-worker, shell, update, jobs, settings, refresh, columns, a11y, install, csp, costs, notifications, sign-in; offline also on xiaomi-17-ultra (before the Jobs change). Worker answers a page load only when the device says it is offline: a test on main forbids it otherwise. Review next, then split (1690 lines).

### 2026-12-25T04:26:41Z
Review round 1 (5 required, 5 optional, 3 nits): fixed all required and optional ones. A change ends what was known before it (page, worker, reads on their way); 401 and sign-out forget at once, in every window; any answer ends 'doesn't answer'; Jobs names the day of kept runs. Left: on Jobs the offline words may be read out twice (its own box is fixed by tests on main); the bar on the legal name's page can name a time while the name itself didn't load.

### 2026-12-25T04:42:13Z
Review round 2 (1 critical, 2 required, 4 optional): fixed. Without a service worker the wait for it never ended, so sign-out and every 401 hung: the time limit now covers both steps (tests with a worker that never comes: signOutHere, watchSession, a 401). A run opened from a kept list keeps that list's time; the runs' time is taken when the runs come. Tests that sign-out and a session gone elsewhere empty the device before the page leaves, seen red without the lines. A saved schedule ends the kept quiet hours. Left, ADR 0013: after a change a part is kept again once it is read again.

### 2026-12-25T05:09:24Z
Review round 3: APPROVE. e2e green on the last commit: offline (chromium 3, xiaomi-17-ultra 3), service-worker 8, account 3, settings 2, jobs 1, costs 2, notifications 1, update 15, refresh 8, shell 30, columns 22, a11y 46. The reports go as client.error.reported, kind serviceworker (client-errors.test.ts), and offline.spec.ts reads the one of an offline page in the server's log. Open: the owner's airplane-mode check on the phone.

### 2026-12-25T10:12:37Z
Live. The owner's airplane-mode check on the phone: good.

### 2026-12-25T10:12:37Z
phase: build -> done
