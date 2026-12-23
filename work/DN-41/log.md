### 2026-12-23T09:47:51Z
Created.

### 2026-12-23T16:40:42Z
Class tables baked in: at most 146.3 kB of JavaScript per route (was 153.8 on main), limit 160. scripts/lib/class-tables.ts holds the settings; its Vite plugin runs in the build, dev and both test setups, and prepare makes the file after an install, for the type check. Old and new cn compared on every pair of the 724 classes in the built CSS (524176 pairs): 12 differ, none in use or worse. border-b (8) is only named in a selector in card.tsx, so its group isn't in the tables; content-[''] twice (2) stays twice; our toast animations twice (2) now merge. Chosen over full tables (all 384 groups): those cost 2 kB more and only help classes our source doesn't have. The other points here stay open.

### 2026-12-23T16:56:15Z
Class tables merged as #101 and live (fifth deploy, 2026-12-23T16:53Z). Main with both PRs: at most 146.5 kB per route. Open here: the unused icons, 0-RTT, the header checks.
