### 2026-12-25T15:37:29Z
Created.

### 2026-12-25T15:38:50Z
Measured in Chromium with a second per page: the emergency worker took over after 17.6 s, and was done after 18.7 s. Now the old one stops after the page it is at. The new browser test fails without the fix (over 10 s) and passed 10 of 10 with it, the older one 10 of 10 too. Almost nothing is lost: a new version starts with nothing kept. With two windows open after a deploy that changed only the server, pages are not kept anew until one closes (ADR 0002).

### 2026-12-25T15:38:50Z
phase: backlog -> done

### 2026-12-25T15:41:21Z
Reviewed by a separate agent: approved. Taken from it: a page that hangs is given up after ten seconds. The older browser test passed 20 of 20.
