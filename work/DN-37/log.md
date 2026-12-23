### 2026-12-22T12:25:47Z
Created.

### 2026-12-23T05:51:25Z
Cause found: the test itself. It asked getNotifications() every 100 ms until the notification was there; Chromium deletes one that is saved but not displayed yet when it is asked in between. Measured on this laptop without a desktop notification service, as in CI: 1 to 5% lost under load when polling, 26 of 49 when asked without a pause, 0 of 134 when waiting for DevTools' 'Notification displayed' event and asking once. The app and its worker were never at fault. Fix: the test waits for that event. No retry, no skip, no assertion changed. 120 of 120 runs pass; a worker that shows nothing and a wrong badge both still fail it.

### 2026-12-23T06:21:31Z
phase: backlog -> done
