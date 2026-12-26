### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:01:35Z
From DN-66's review: the index (status, created_at, id) of L3 isn't in any migration yet; the list needs it. Plain ascending columns: with desc() Drizzle writes NULLS LAST and Postgres sorts by hand for ORDER BY … DESC (foundation's job_runs_newest has that, too).

### 2026-12-25T23:38:06Z
phase: backlog -> build

### 2026-12-25T23:38:06Z
Server side first (the owner's plan for the night; the screen waits for the prototype): contract.ts, lead.list, lead.overview, index leads_in_view, wired into src/server/api.ts with an empty list of sources (src/server/leads.ts). Left for their own tasks, as additions to LeadRow: hasQuestion (DN-76), leavesAt (DN-80). A view of two statuses is one query, so a lead that moves meanwhile can't show twice. Search without an index of its own: with 20,000 leads and 60,000 sightings in PGlite, 2 to 14 ms.

### 2026-12-25T23:54:10Z
Review round 1 by a separate agent: two Required, both fixed, tests first. A view of two statuses reads the index once for each (union all, Merge Append, no sort); names are kept in NFC, or a search missed them. Also taken: the page starts at its place in the index (pair comparison), a site with special letters is found, a pasted tab in the search, and tests for the backslash, equal times over two statuses and the title before the text.

### 2026-12-26T04:29:29Z
Server side merged as #224, after a separate review and with every CI check green. The screen waits for the prototype.

### 2026-12-26T11:54:30Z
Built test-first: store (leads-page.ts), words, then the screen. Choices: plain validateSearch, not Zod, which would add Zod to the first load; words of a search live in the history entry only; keys, Save/Dismiss and Undo are DN-70, Add is DN-71, a row opens nothing until DN-73. Found by the browser tests and fixed: focus lost while the list loads (its section now stays), New not marked current for a hand-edited address, showing new ones scrolled past the views. Split over three PRs for the 1,000-line limit.

### 2026-12-26T12:06:23Z
Lighthouse on /leads, first visit without a cache: 77 on the local server (it doesn't compress), 89 compressed as Cloudflare serves it; 100/100 for accessibility and best practices. Pages hold no data (SPEC-foundation), so the leads can come only after the code. Tried and dropped: the list as a normal part of the page: 195 kB, over the budget, and 88. A return visit, with the service worker, on slow 4G and a 4x slower processor: drawn after 1.0 s. The HTML has the search and the views already. Whether /leads joins the 95 is the owner's to decide.

### 2026-12-26T12:17:38Z
Review round 1 by a separate agent: 5 important, all fixed, each with a test that failed first. (1) after a swipe, Refresh asked nothing; (2) a page and a look at the same time could lose leads; (3) a big batch replaced what you read: now it waits, '25+ new'; (4) typed words dropped by a look or another view within the pause; (5) focus lost after Clear filter and Try again. Also taken: the view you are in makes no new history entry and ends a search through every view; Back to other words of the same address; nobody twice in a search through every view; new ones are said; text typed before the code is here is kept. Left: every pause in typing repeats the five calls once 'everywhere' is on, as in the prototype the owner chose; offline another view is a card until DN-81.

### 2026-12-26T12:38:34Z
Review round 2 by the same separate agent: approve. All five optional notes taken as well: nothing is written in the entry of a page on its way; the focus goes to Try again when the load after a button that went fails; the chosen source and the view you are in make no history entry; no '25 new' without the plus. Checks on the whole: check:task 0 (4501 tests, changed lines 98.2%, project 99.5%), browser tests 22/22, e2e leads and swipe green on both profiles, /leads 142.8 kB of 160. Simplify: done while splitting (moveFocus, stayHere, page.on). a11y: axe in both themes and contrast on drawn pixels are in the browser tests, so no audit of its own. Five PRs: words and rows, the store, what happens at once with the address and the end, the screen, browser and e2e tests.

### 2026-12-26T12:57:19Z
Last look by the same separate agent: approve, two optional notes, both taken: a load that fails late moves the focus only when nobody has it, and Clear filter in a new tab leaves it. CI found what the laptop runs had left out: update.spec.ts opened Leads for the first time without a server, which was fixed text and now asks. The test opens it once before, keeps its check, and also opens a screen that was never open. 17/17 on both profiles. #261 failed once in passkey.spec.ts:196, which has nothing to do with it: DN-97.
