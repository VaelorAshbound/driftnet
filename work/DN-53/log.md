### 2026-12-25T05:27:41Z
Created.

### 2026-12-25T05:27:51Z
Owner, 2026-12-25: 'Yes' (W8), after being told that the database stays in the US, the code goes beside it, and that the app's first page may take about 0.2 s longer. Cloudflare's docs name a region hint for low-traffic Workers; Void checks after the deploy that Cloudflare kept it. Cron runs aren't placed (docs).

### 2026-12-25T05:32:23Z
Reviewed by a separate agent: approved. Cloudflare's docs name one thing a placed request loses: ctx.props, unused here. They don't say it of cf-connecting-ip, so that is checked after the deploy. Going back to an older version should bring Smart Placement back with it: slower, still works.
