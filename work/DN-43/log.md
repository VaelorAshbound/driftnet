### 2026-12-23T11:07:13Z
Created.

### 2026-12-23T11:38:16Z
Measured through a counting proxy (2026-12-23): a first install takes the six icon files whole, and so does every update (468 kB), while no build file with the same name is fetched again. The app and its worker use three of the six.

### 2026-12-25T13:32:23Z
Stored: favicon, manifest, icon-192 and monochrome-512 (both named by src/sw-push.ts; a test compares). Out: icon-512 and both maskable ones, 408 kB of every update. Owner approved the changed test (W10).

### 2026-12-25T14:49:37Z
phase: backlog -> done

### 2026-12-25T14:49:37Z
Merged 2026-12-25, all checks green on the pull request and on main. Not live yet: waits for the next deploy.
