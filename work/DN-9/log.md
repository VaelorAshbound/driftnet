### 2026-12-12T12:45:58Z
Created.

### 2026-12-13T12:43:00Z
Depends on DN-14's update prompt (review of PR #29): an installed app kept in recents never closes, so a new worker (with a push-handler fix) can wait for days. Either land DN-14's 'update ready' prompt first, or send SKIP_WAITING when no client is visible. Also: check whether notification icon fetches follow the worker's CSP (SW_CSP) with an e2e test.

### 2026-12-13T13:24:38Z
Notification badge: the manifest's monochrome icon isn't used automatically; pass /icons/monochrome-512.png as badge in showNotification, and check it reads at status-bar size (review of the DN-10 manifest).
