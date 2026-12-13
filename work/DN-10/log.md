### 2026-12-12T12:45:58Z
Created.

### 2026-12-13T06:18:31Z
From DN-6 review (PR #21): the service worker script gets the allow-nothing CSP (public/_headers /* for a static /sw.js, NO_CONTENT_CSP from the Worker entry otherwise), and a worker's own CSP governs its fetches. Add a /sw.js rule to public/_headers: '! Content-Security-Policy' then 'Content-Security-Policy: default-src 'none'; connect-src 'self'; script-src 'self'' (plus whatever the chosen tool's precache needs), with an e2e check that the worker installs and fetches.

### 2026-12-13T11:14:22Z
From DN-7: measure installed (standalone) insets and the refresh rate with power saving OFF (DN-7's 60 Hz was in power-saving mode). Test install in Brave (owner's browser).
