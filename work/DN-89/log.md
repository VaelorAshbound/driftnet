### 2026-12-26T05:40:22Z
Created.

### 2026-12-26T06:05:03Z
phase: backlog -> build

### 2026-12-26T06:12:25Z
First step: what calls a server function (serverFnFetcher, its frame decoder and all of seroval) is a file of its own, loaded with the first call (scripts/lib/server-calls-later.ts). The app has no server function. Measured with vp build and size-limit, before -> after: the file every page loads 138.7 -> 126.5 kB, Devices 159.05 -> 146.9, so the empty Leads page goes from 153.1 to about 141. Looked at and left: the error card (about 2 kB), because it is needed just when files don't load; cn with its tables (8 kB), which every component merges its classes with; react-dom and the router, which are the app. Browser tests run: error, offline, server-error, service-worker, built-worker, csp, shell, update: 77 pass.

### 2026-12-26T06:29:26Z
Review: approved. Its finding is taken: the build now looks at the finished files, so the code can't come back to every page by another way in either (tested). Before the screens of Leads the largest page has 13 kB left.

### 2026-12-26T06:29:26Z
phase: build -> done
