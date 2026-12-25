### 2026-12-25T05:27:41Z
Created.

### 2026-12-25T05:27:51Z
Owner, 2026-12-25: 'Yes' (W8), after being told that the database stays in the US, the code goes beside it, and that the app's first page may take about 0.2 s longer. Cloudflare's docs name a region hint for low-traffic Workers; Void checks after the deploy that Cloudflare kept it. Cron runs aren't placed (docs).

### 2026-12-25T05:32:23Z
Reviewed by a separate agent: approved. Cloudflare's docs name one thing a placed request loses: ctx.props, unused here. They don't say it of cf-connecting-ip, so that is checked after the deploy. Going back to an older version should bring Smart Placement back with it: slower, still works.

### 2026-12-25T10:12:37Z
Live: cf-placement says remote-…, the settings say targeted, aws:us-east-1. The server's part of settings/get, account/get and jobs/list is 6 to 26 times shorter; the first page opens as fast as before. Still open: that cf-connecting-ip is the visitor's. The logs don't keep it, so it needs two networks (DN-27).

### 2026-12-25T14:49:37Z
How to check the last box, two minutes, locks nobody out (it uses the public health check, 30 a minute per network): 1. From the laptop, on its Wi-Fi, ask /api/health until it says 429. 2. Within that minute the owner opens /api/health on the phone, on mobile data, not Wi-Fi. {"status":"ok"} means each network is counted on its own: done. 429 means every visitor shares one count: then the limits need another key. Not the sign-in limit: that one could keep the owner out.
