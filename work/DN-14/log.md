### 2026-12-12T12:45:58Z
Created.

### 2026-12-13T09:25:19Z
From the DN-6 PR #25 review (deferred here): when the shell adds dynamic routes (e.g. /leads/$id), e2e/a11y.spec.ts SCREENS needs a sample URL per route pattern (the coverage guard lists patterns, page.goto needs a real path). Also consider one shared screen list for a11y.spec.ts and csp.spec.ts.

### 2026-12-15T11:47:49Z
Added from DN-12 (owner, 2026-12-15): web-perf and a11y audits before the shell's first deploy, plus one manual screen-reader pass on the phone. The bar's page stack (useSubPage, claim levels, focus only when a new page is on top and after first touch) is worked out in the prototype on feat/dn-12-screen-prototypes; reuse its rules and its unit tests.

### 2026-12-22T12:59:25Z
From DN-13 (2026-12-22): (1) the toast must clear the tab bar: checked here, as DN-13 has no tab bar. (2) The owner tried TalkBack and won't use it, so the 'one manual screen-reader pass on the phone' criterion needs their decision when this item is planned: another way to run it, or drop it knowingly. (3) Run the web-perf and a11y audits here, on the real shell.

### 2026-12-22T13:00:20Z
phase: backlog -> define

### 2026-12-22T13:04:28Z
Plan written: tasks/foundation/dn-14-plan.md (9 tasks, 6 PRs). Waiting for the owner's approval, and two answers: Orca on the laptop instead of TalkBack, and exception W4 (assertions on the placeholder 404 and error pages).

### 2026-12-22T13:06:04Z
Owner, 2026-12-22: leave the screen-reader pass out. Criterion dropped from the item and the plan (T8); axe and the Playwright checks of names, landmarks, focus and keyboard stay. Still open: approval of the plan and exception W4.

### 2026-12-22T13:09:27Z
Owner, 2026-12-22: 'Go' (plan and exception W4 approved). Corrects the entry above: the screen-reader criterion is NOT dropped. The app must be screen-reader and TalkBack ready; only the owner's own testing is left out. New T8: the agent runs TalkBack in an Android emulator and Orca in a container (Guidepup) and reads their speech logs. Not tried yet; a short run follows T1.

### 2026-12-22T13:09:27Z
phase: define -> build

### 2026-12-22T13:11:10Z
Owner, 2026-12-22: don't waste much time on the screen reader. T8 is one run of 30 minutes at most: TalkBack in an emulator, or Orca if it isn't talking after 15 minutes.

### 2026-12-22T13:12:21Z
T0: exception W4 committed on its own (187760c on docs/dn-14-plan). The owner approved W4 ('Go') and, away from the laptop, asked the agent to run the FLOOR_CHANGE_APPROVED=DN-14 command itself: used once, for that one line. PR opened. T1 is stacked on 21851b4, without W4.

### 2026-12-22T13:31:55Z
T1 done, in two stacked commits (one was 1151 lines, over the limit): feat/dn-14-t1-frame 57d91bc (frame, five tabs, designed 404) and feat/dn-14-t1-more (six pages under More, focus on their name). PR #72 merged as f9454a2. Evidence on the second: vp check clean, vp test run --coverage 1126 passed, project coverage 100%, playwright 223 passed on both devices (routes, titles, landmarks, CSP reports, focus forward and back, axe in both themes, 360px with a 63-letter word, safe areas). JavaScript per route 138-141 kB of 160 (was 111): cn with tailwind-merge 16 kB and the icons 5 kB now load everywhere. Next: T2 tab bar.

### 2026-12-22T13:49:44Z
T2 done on feat/dn-14-t2-tab-bar, stacked on feat/dn-14-t1-more. The lens is one layer placed by aria-current through :has(), so there is no state to keep in step. Tapping the current tab: the router puts the old scroll back 4 ms after ours, so that tap never reaches it (to-top.ts). Evidence: pnpm check:task clean (1134+ unit, coverage 100%), playwright 225 passed on both devices, browser tests 472 passed (whole suite) with 20 for the bar, Lighthouse and scripts/security.sh pass, 138-141 kB per route of 160. Faults put in on purpose and caught: reduced motion, forced-colours lens, more-contrast icon, outline under the lens, toast over the bar. CI failed first on #73 (plain links 16px high, Lighthouse target-size: now 48px) and #74 (edited assertions the PR below had added: now added beside them). Next: checkpoint 1 with the owner on the phone, then T3 and T4.

### 2026-12-22T15:16:36Z
Checkpoint 1 passed: the owner tapped through the tabs on the phone, 'Looks good'. Then /code-simplify (one Main for both kinds of screen) and a review by a separate agent of the whole stack: 0 critical, 2 required, 5 optional, 2 nits. Fixed, each with a test that failed first: Inbox and Deals off the screen with large text or zoom; no current tab when the address has a query; Back after the skip link lost the scroll; the browser's own box around a page's name; and before the review, the skip link's outline was never drawn. Tests added for breaks nothing noticed: the 560px column, text cut by the card, five different icons, the skip link's layer. Kept for later, in the plan: toasts from 1024px (T3), page edges of an error in the frame (T5, no deploy before it), JavaScript room for the toaster (T6). Left as they are: no test for hover, pressed and scrollRestoration (the browser restores the scroll without it today). Evidence: check:task clean, 1136 unit, coverage 100%, 26 browser tests for the bar, 231 e2e on both devices, Lighthouse passes, 139-142 kB per route of 160.

### 2026-12-22T15:23:17Z
Zooming with the fingers is off inside the app (owner's request, 2026-12-22): touch-action pan-x pan-y on the root when the frame is there. Not the viewport meta: axe and Lighthouse fail it, and it would reach pages outside the frame, which keep the browser's zoom. The e2e test pinches with two real touch points: 5x without the change, 1x with it, and one finger still scrolls (synthesizePinchGesture did nothing headless, so it proved nothing). Evidence: check:task clean, 1136 unit, 233 e2e on both devices, Lighthouse passes. Not checked on the real phone yet.

### 2026-12-22T16:35:29Z
T3 done: the Columns layout from 1024px. The menu (components/shell/menu.tsx) and the tab bar read the same list (places.ts); the window's width shows one of them, so there is never a second nav in the accessibility tree. The main column is 600px and starts at 108, 235.5, 304 and 624px at 1024, 1279, 1280 and 1920, on every route, by 100vw so a scroll bar can't move it. Breakpoints are in rem: large text keeps the phone's layout. All rows get the filled icon where you are (the prototype filled only the tabs'). Found by the tests: under forced colours the browser's plate behind text hid the chosen row's name, and a short window cut the focus outline. The menu cost 11 kB on every page, the phone's too; the build now drops the four Phosphor weights nothing uses, so pages are 140-143 kB of 160 (139-142 before T3), which also makes room for T6. Eleven deliberate breaks, all caught after two tests were added. Evidence: check:task clean, 1145 unit, coverage 100%, 497 browser tests, 273 e2e on both devices, Lighthouse passes, security scan clean. Not checked: a window with a classic scroll bar (headless Chromium hides it), a real laptop.

### 2026-12-22T17:27:23Z
T4 done: the More page (Account, Engine, Coming later), the top bar on it and on every page under it, and a round button on Today that leads there on a phone (the prototype had it, the plan's text didn't; without it nothing on a phone led to More). The bar is sticky inside a track; only the track's height is written, when the scroll turns around: at 4x CPU slowdown, 516 scroll events made 6 writes, longest main-thread task 7.6 ms (second run 8.2), none over 16. The arrow is a link; when the page before is its target it goes back (Navigation API, Baseline since January 2026; older browsers get the plain link). Found by the tests: Chrome scrolls to a focused control before it says so, so reaching the arrow by keyboard moved the page 500px (now put back); a control could sit under the bar without the browser scrolling (scroll-margin on focus); a long group name stuck out of its card. From 1024px the bar is level with the menu (16px, was 12). A long name takes two lines in the same 48px, so 200% text loses nothing. Thirteen deliberate breaks, all caught after two tests were made stronger. Evidence: check:task clean, 1176 unit, coverage 100%, 525 browser tests, 283 e2e on both devices, Lighthouse passes, 142-144 kB per route of 160. Not checked: a real phone, Firefox and Safari.

### 2026-12-22T18:29:07Z
Simplify (one key check, one column margin, one e2e open) and a review by a separate agent of T3 and T4 together: approved, 0 critical, 0 required, 4 optional, 1 nit. Fixed, each with a test that failed first: moving between two pages of the same route (a later /more/jobs/1 to /2) opened the second one scrolled down; the arrow pressed twice at once went back two pages, once out of the app (now navigation.traverseTo the page's own entry); Today's bar lost its place while the wide layout hid it, and wrote a style on every scroll event there; the menu cut its last row in a window of 672 to 736px with safe areas. Tests added for the breaks nobody noticed: the arrow in view, taller text, the menu's safe areas and scroll limit, the press under reduced motion, a page further up. Twelve breaks tried again, all caught. Not done: the bounce at the bottom of a page on iPhones may bring the bar in early. Harmless, reasoned only (no Safari here), and the fix would trust the page's maximum scroll, which Android's moving address bar makes unsure.

### 2026-12-23T06:37:17Z
T5 done: the error card (the 404 was done with T1). A screen that fails is replaced by 'Jobs didn't load', Retry and the request id; the frame, the top bar and the way back stay, and focus lands on the screen's name. The card reports the error itself with its route id, and the id it shows is that report's, so it finds the log line (e2e: Jobs' own code file swapped for a broken one, on both devices). Retry runs a failed loader again in place, with a spinner and focus kept; a crash while drawing or a code file that didn't arrive reloads, because the router never recovers those. Found by a throwaway page with a loader that fails on the server: TanStack Start writes the error's text into the page's HTML, and the server logged only '500'. Both fixed in src/start.ts (error text hidden from pages and server functions, the real one logged as foundation.page.failed), before any screen has a loader. That file switches off Start's guard against cross-site calls, so it is added back and tested (403 on the built app). Sixteen deliberate breaks, all caught after two tests were added. Not checked: a real phone, Firefox, Safari, a screen reader (T8).

### 2026-12-23T07:13:15Z
T5 simplified, then reviewed by a separate agent (code-review-and-quality): 2 required, 4 optional, 2 nits. Fixed, each with a test that failed first: a thrown string or object still reached the browser (our code can't throw one any more: two lint rules; a library's must be caught where it is called); while Retry worked, leaving for another screen renamed the card to that one and pulled focus back; the card took focus on any reload of its page; a report that never arrived was never sent again; the id of a server failure led to a line without the reason (it is now the page's own request id, and no second report goes out). New e2e on the built Worker for src/start.ts: a server function's error text stays on the server, other sites get 403. Eight more breaks, all caught. Older problems it found are DN-39.
