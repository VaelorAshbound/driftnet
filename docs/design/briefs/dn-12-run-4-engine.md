# DN-12 run 4 of 4: jobs and costs

Brief for `/prototype`. Read with: `AGENTS.md`, `CONSTRAINTS.md`,
`docs/design/tokens.md` (version 1.1), `SPEC-foundation.md` sections 5 and 6
and contracts C0, C3, C4 and C5, `CAPABILITY-MAP.md` (module ids for job
names), the run 1 to run 3 briefs and `docs/design/screens.md` sections 1 to 3.

## The one thing

The two Engine pages behind More: **Jobs** (what ran in the background, what
failed, what runs next) and **Costs** (this month's spend against the cap).
The owner doesn't live here. They come when a "job failed" push arrives, or
when they wonder "is it still finding leads?" and "what is this costing me?".
So each page must answer its question in one look, then let them act: retry a
failed run, raise the cap.

The look is decided (tokens 1.1, runs 1 to 3). The pages render inside the
run 1 frame: tab bar on the phone with More as the way in, Columns from
1024px (main column 600, side column 320). Variants differ in **what each page
shows first**: the runs, the jobs, or one combined engine view.

## Variants: 3, each a different answer to "is the engine OK?"

| Name | Axis | Idea |
|---|---|---|
| Feed | Time first | Jobs: every run, newest first, grouped by day ("Today", "Yesterday"), with filter chips (All, Failed, Running). Costs: a cap meter (spent, held, left) on top, then spend by service, then by AI task. Like a bank statement. |
| Per job | Health first | Jobs: one row per job ("Find new places, monthly"), with its last outcome, next run and "2 failed this week". Tap a job for its runs. Costs: a chart of spend per day this month, with the cap as a line and a forecast to month end, then the breakdowns. |
| Engine | One page | Jobs and Costs merged into one **Engine** page: a status line ("All running · $23.40 of $60"), **Needs you** (failed runs with Retry), **Running now**, **Next up**, and the cap meter. Full run history and full breakdowns are one tap deeper. More would list one item, Engine, instead of two. |

If two end up too close, cut one and say so.

## Pages and states

Picker per PICKER.md, plus `page=jobs|run|costs` (Engine: `engine|jobs|run|costs`),
`state=…` (one value per item below) and `theme=light|dark|system`.
Route: `/prototypes/engine`.

### Jobs

Job names in plain words, the id in details: `sources-places.import-month`
reads "Find new places, monthly"; `sources-jobs.fetch-boards` "Check job
boards"; `audit.run` "Audit a site"; `outreach.send-due` "Send approved
emails"; `inbox.fetch` "Check for replies"; `foundation.spend-reconcile`
"Check AI costs with OpenRouter".

1. **Loading**: a skeleton list.
2. **Nothing yet**: no run has happened. Says what will run and when ("Check
   job boards runs every hour from when you turn on a source"), not a blank
   list.
3. **Ready**, with every run status from C3: **done** (its summary: "41 new
   places, 3 already known"), **skipped** (the reason, styled as normal, not
   as an error: "Nothing new since last month"), **queued**, **running**
   ("Attempt 2 of 5 · started 40 s ago"), **retry waiting** ("Tries again in
   5 min: the board didn't answer") and **failed**.
4. **Failed**: the error code and the stored, redacted text, the attempt
   count, and **Retry**. Retry answers at once: the row becomes "Queued
   again". If it already restarted elsewhere (`CONFLICT`): "This run already
   started again." Failed runs never hide in the middle of a long list: the
   variant decides how they come first.
5. **Run details** (`jobs.get`): job name and id, started, ended, duration,
   attempts, outcome, summary or error, run id with Copy (to match logs).
   Never the payload (only its hash exists) and no personal data.
6. **From a push**: a "job failed" push opens this run's details, with a way
   back to the list.
7. **Filters and paging**: by status and by job; "Show more" loads the next
   page (cursor). A filter with no results says so and offers "Clear filter".
8. **Live**: while the page is open, running rows update (fake with a timer:
   running → done). No jumping list: new runs slide in at the top only when
   the owner is at the top; otherwise "2 new runs · Show".
9. **Offline, load failed**: as in run 3. Offline: the last loaded list with
   its age ("As of 14:02"), Retry off with the reason.

### Costs

10. **Loading**: a skeleton meter and rows.
11. **No cap set**: the cap falls back to $0, so every AI call is refused.
    Lead with it: "No monthly cap. AI drafts and audits are off until you set
    one." and **Set a cap**. This is the most important empty state in the app.
12. **Ready**: spent, **held** (reserved for calls still settling, explained
    in one line: "Held while 2 AI calls finish. Unused money comes back."),
    and left, against the cap.
13. **Close to the cap** (80% or more): a warning with what happens next
    ("At $60, AI drafts and audits pause until 1 January").
14. **Cap reached**: "AI paused" with what stopped and what still runs
    (sending approved emails, checking replies and job boards don't use AI),
    and **Raise the cap**. Never a way to go over it once.
15. **By service** (C4 `byService`): AI (OpenRouter), browser runs, email,
    database. Each with its amount and share. A service with $0 still shows.
16. **By AI task** (`byTask`): task name in plain words, calls, total,
    average per call ("Draft first email · 112 calls · $4.10 · 4¢ each").
17. **Unknown outcomes**: calls that timed out keep their full reservation
    until the nightly check: "$0.80 waiting for OpenRouter's numbers (checked
    every night)".
18. **Other months**: last month and earlier, read-only, with the cap that
    applied then.
19. **Change the cap**: a money field (typed as "60", stored as cents). Below
    what's already spent: a warning before Save ("AI pauses at once"). Save,
    saved, `CONFLICT` (shows the other device's value, "Use theirs" or "Keep
    mine"), `VALIDATION_FAILED`.
20. **Offline, load failed**: as in Jobs; the cap can't change offline.

**Idea to keep or cut: cost per result.** Under the breakdowns, one line that
ties money to output: "This month: 64 sites audited at 9¢ each, 112 drafts at
4¢ each." It answers the real question ("is it worth it?") better than a
total. Wide screens put it in the side column, with the forecast (Per job) or
the status line (Engine).

## Rules (runs 1 to 3 hold; these add to them)

- **Money**: integer cents in data; shown as dollars with cents under $100
  ("$23.40"), cents alone under $1 ("4¢"); tabular figures so columns line up.
- **Time**: relative for the recent past ("40 s ago", "2 h ago"), the time of
  day for today's future ("Next at 15:00"), dates otherwise; UTC, marked
  with Z where a full timestamp shows. Durations as "1 min 12 s".
- **Status** never by colour alone: an icon and a word with every colour.
  Failed uses the destructive colour; skipped is neutral, never red.
- **Meter and chart**: built per the `dataviz` skill (load it before the first
  chart line): the cap meter is a labelled bar with the numbers in text
  beside it, not a ring; the chart has a text alternative (a table or a
  summary sentence) and reads in both themes.
- **Glass budget**: as run 1. Rows, meters and charts inside a card are not
  glass.
- **Motion**: page changes instant; a new run row fades in; a running row's
  "started 40 s ago" ticks without moving anything. Nothing moves under
  reduced motion except opacity.
- **Data**: made up: invented amounts, a $60 cap, invented counts. Job and
  task names from the capability map. No lead names, domains or emails in
  any summary or error ("41 new places", never which ones).
- **Dev only**: `/prototypes/engine`, `notFound` outside DEV, unique strings
  in `PROTOTYPE_MARKERS` and the 404 loop, assets in `-shell/`.

## Verify before showing me

Run 3's list, at 360, 400, 400×500 (keyboard), 768, 1024, 1280 and 1440, on
every page:

1. `vp check` clean; `e2e/prototype.spec.ts` passes after `vp build`.
2. Console clean; axe 0 violations and 0 incomplete, both themes, phone and
   1280, every state.
3. Pixel test for text on cards, meters, chart labels and the side column:
   every pair at or above its floor.
4. `impeccable@4.13.11 detect` at 400x869 and 1280x800; findings fixed or
   explained.
5. A keyboard-only walk: open a failed run, retry it, hit the conflict,
   filter to Failed and clear it, show more, change the cap below spent,
   switch month.
6. Screenshots of each variant at 400 and 1280, both themes, sent to me.
   Close every browser and server when done.

## Hand back

- The picker URL and keys; the variant table (when right, its cost).
- A draft `screens.md` section 4: each state and what feeds it:
  `jobs.list` (`status`, `jobId`, cursor), `jobs.get`, `jobs.retry`
  (`CONFLICT`); `spend.summary` (`capCents`, `spentCents`, `reservedCents`,
  `byService`, `byTask`), `spend.setCap` (`expectedVersion`, `CONFLICT`,
  `VALIDATION_FAILED`); the `job-failed` push from C5.
- Contract gaps found while building, listed for later tasks, not decided
  here. Likely: C3 has no "next run" for scheduled jobs and no per-job
  summary (Per job and Engine need both); `spend.summary` has no per-day
  series (the chart), no call counts per task, no unknown-outcome amount;
  run 4's answers below may add more.

## Answers (owner, 2026-12-15Z)

1. Push at 80% of the cap: **yes**, once a month, "system" kind.
2. The cap stops **AI only**.
3. Run history: **14 days**. Kept beyond that: each job's latest run (a
   monthly job would otherwise show no history for half the month) and failed
   runs until retried or dismissed.
4. Dismiss for failed runs: **yes**.

## Open questions (as asked)

1. **Warn before the cap: a push at 80%?** Recommended: **yes**, once per
   month, as the "system" kind. Finding out after AI paused is too late.
2. **What does the cap stop?** Recommended: **AI only**. Browser runs, email
   and the database are counted and shown, but sending approved emails and
   checking replies keep working at the cap. (In the spec only AI calls check
   the cap; this makes it visible.)
3. **Keep run history how long?** Recommended: **90 days**, failed runs
   until you retry or dismiss them. Enough to see patterns, small enough to
   keep the database cheap.
4. **A "Dismiss" for failed runs** (not retried, just no longer "needs
   you")? Recommended: **yes**. Some failures fix themselves on the next
   scheduled run.

## Out of scope (other runs or modules)

- The real jobs runtime, ledger and cap: foundation tasks after DN-12.
- What each job does, and the sources, audits and outreach behind them:
  their own modules.
- Per-task caps (C4 allows them; no screen until a module needs one).
