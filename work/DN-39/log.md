### 2026-12-23T07:13:15Z
Created.

### 2026-12-23T09:09:17Z
From /ship on 8192a90: anyone can also write error-level lines by posting to /_serverFn/<anything> with a hand-made Sec-Fetch-Site header (500, logged as foundation.page.failed). Answer 404 there while no server function exists, then a rate limit. hono 4.13.26 fixes an advisory that only affects AWS Lambda.

### 2026-12-24T17:26:33Z
phase: backlog -> build

### 2026-12-24T17:26:33Z
What libraries print goes through a guard on the Worker's console (console-guard.ts): one line of ours, redacted, with the request id; an error we logged in the same request isn't said twice. A page that crashes while it is drawn logs foundation.page.failed and answers 500, its HTML still goes out. An error's causes are logged, three deep, without stacks. Error reports: five in ten minutes instead of five in a page's life.

### 2026-12-24T17:38:23Z
Review round 1: four required findings (SQL through a cause, a logger that could throw, 200 after a logged crash, half a password). All fixed test-first in 553808f, plus most optional ones; second round running.

### 2026-12-24T22:57:11Z
Merged: #136, 19 checks green, second review round approved. In production with the next deploy.

### 2026-12-24T22:57:11Z
phase: build -> done
