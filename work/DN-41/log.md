### 2026-12-23T09:47:51Z
Created.

### 2026-12-23T16:40:42Z
Class tables baked in: at most 146.3 kB of JavaScript per route (was 153.8 on main), limit 160. scripts/lib/class-tables.ts holds the settings; its Vite plugin runs in the build, dev and both test setups, and prepare makes the file after an install, for the type check. Old and new cn compared on every pair of the 724 classes in the built CSS (524176 pairs): 12 differ, none in use or worse. border-b (8) is only named in a selector in card.tsx, so its group isn't in the tables; content-[''] twice (2) stays twice; our toast animations twice (2) now merge. Chosen over full tables (all 384 groups): those cost 2 kB more and only help classes our source doesn't have. The other points here stay open.

### 2026-12-23T16:56:15Z
Class tables merged as #101 and live (fifth deploy, 2026-12-23T16:53Z). Main with both PRs: at most 146.5 kB per route. Open here: the unused icons, 0-RTT, the header checks.

### 2026-12-25T10:47:57Z
Sign-in page's JavaScript 159.6 -> 155.7 kB, no other page heavier: the places' icons left places.ts (which every page loads through route-error.tsx) for place-icon.tsx. Tried and dropped: rolldown codeSplitting groups (every page 7-10 kB heavier), and a separate file while screens still imported the same icons (ten tiny files, pages +2.2 kB).

### 2026-12-25T17:12:55Z
Live 2026-12-25T17:10Z (Worker f6502848): zstd on HTML, JS and CSS, HTTP/3 answers, no Vary: Origin on JS or CSS. Of the icons only icon-192 is still in the service worker's list. Lighthouse on the live sign-in page: 99 / 100 / 100, LCP 1.1 to 1.4 s, CLS 0. Open: only 0-RTT, the owner's choice.

### 2026-12-25T20:49:06Z
Owner, 2026-12-25: 0-RTT stays off. Cloudflare uses it only for GET, HEAD and OPTIONS (its docs), so nothing that saves or sends could be repeated; the gain is about one round trip per cold open, reasoned, not measured. Look again if opening feels slow on mobile data.

### 2026-12-25T20:49:06Z
phase: backlog -> done
