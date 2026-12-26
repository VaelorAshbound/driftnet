# Implementation Plan: leads (module 2 of 14)

Source spec: [SPEC-leads.md](../../SPEC-leads.md) (approved 2026-12-25)
Work item: DN-62 · Tasks tracked in `wi` as children of DN-62 (DN-63 … DN-83). This file is the
ordered index; each item holds its acceptance criteria, verification and files. L-numbers are
stable labels; the order is this list.

Status: approved by the owner, 2026-12-25, with the changes to the spec and the ruleset of DN-83

## Overview

First the store that a source can fill, with no screen. Then what the owner does every day: look,
save, dismiss, add, read, note. Then what needs the most care: the same or not, joining, deleting,
forgetting. Each task leaves the app working, and from L7 on each ends in something to see.

## What depends on what

```
L0 CI, L1 who is who ─► L4 record ─► L5 status, events ─► L6 changes
                            │              │
L2 page helpers ────────────┼──► L7 list ──┴─► L8 save, dismiss
L3 prototype 1 ─────────────┘      │     └───► L9 add
   └► L10 prototype 2 ──► L11 lead's page ─► L12 notes, L13 edit
                                  └► L14 question ─► L15 join ─► L16 its screen
                                                       └► L17 delete ─► L18 two months
L19 offline ◄ L2, L12, L16, L17        L20 acceptance ◄ all
```

## Architecture Decisions

- **Who is who comes first, and pure (L1).** It is the riskiest rule: a wrong join mixes two
  strangers. As plain functions it can be tried on many pairs in milliseconds.
- **Keys, sightings and notes remember the lead they came with, from their first migration.** Taking
  apart (L15) needs it, and it can't be found out afterwards.
- **A table comes with the task that uses it.** Six migrations (L4, L5, L12, L14, L15, L17), each only
  adds, one merged at a time.
- **No module's screen reaches into another.** `Source` and `LeadsAccess` are put together in
  `src/server`, as the jobs and the AI are today.
- **A store with nothing in it stays one centred card, "No leads yet".** Eight lines in
  `e2e/` (update, error, swipe) and the test of the columns rely on it. So none of them changes.
- **Two prototypes, both early (L3, L10).** They wait for the owner; L1, L2 and L4 to L6 don't, so
  there is always something to build.
- **Security- and money-grade checks for four folders:** `identity`, `status`, `join` and `forget`
  are tested by mutation, 70% as elsewhere.

## Your answer

**Answered by the owner, 2026-12-25: yes to 1, the third door.**

**How may other modules use foundation's page helpers (L2)?** Today a module may be entered by two
doors, `index.ts` (server) and `contract.ts`. The helpers run in the browser and fit neither.

1. **A third door, `client.ts`** (recommended). One place that says what is shared; nothing moves.
   It changes one sentence in `CONSTRAINTS.md` ("only through `index.ts` or `contract.ts`"), so it
   needs the owner's yes and the label `floor-change-approved/DN-64` on that PR.
2. **Handing the helpers over from the routes.** No rule changes, but every screen of 13 modules
   carries them along by hand.
3. **Moving them out of foundation.** Clean too, but the floor guard counts each moved test file as a
   deleted one, so it needs more exceptions than 1.

## Task List

### Phase 1: The store
- [x] DN-83 · L0 A merge waits for the database tests too (S)
- [x] DN-63 · L1 Who is who: what a sighting is recognised by (M)
- [x] DN-64 · L2 Foundation's page helpers, for every module's screens (S)
- [x] DN-65 · L3 Prototype: the Leads list and Add (S)
- [x] DN-66 · L4 A source hands over what it found (M) ← L0, L1
- [x] DN-67 · L5 Status, and the timeline (M) ← L4
- [x] DN-68 · L6 What changed: how later modules hear of leads (S) ← L5

### Checkpoint A: a source can fill it (owner: 10 minutes)
- [ ] The made-up source and the made-up later module work against L1 alone
- [ ] Every DB test green in CI, as the app role
- [x] The first prototype is chosen

### Phase 2: Every day
- [ ] DN-69 · L7 The Leads list (M) ← L2, L3, L4
- [ ] DN-70 · L8 Save and Dismiss, with Undo (M) ← L5, L7
- [ ] DN-71 · L9 Add a lead by hand (M) ← L5, L7
- [ ] DN-72 · L10 Prototype: a lead's page, and "Is this the same?" (S) ← L3
- [ ] DN-73 · L11 A lead's page: who, where found, what happened (M) ← L5, L7, L10
- [ ] DN-74 · L12 Notes (M) ← L9, L11
- [ ] DN-75 · L13 Change a lead: name, website, status (S) ← L11

### Checkpoint B: on the phone (owner: 20 minutes)
- [ ] First deploy of the module, if the owner says yes: two migrations or more, and the
      secret `LEAD_HASH_KEY` before it (`docs/runbooks/lead-hash-key.md`)
- [ ] The owner adds, saves, dismisses, reads and notes a made-up lead with one thumb
- [ ] What feels wrong becomes items before Phase 3 starts

### Phase 3: Care
- [ ] DN-76 · L14 The question "Is this the same?" (M) ← L11
- [x] DN-77 · L15 Join two leads, and take them apart (M) ← L12, L14
- [ ] DN-78 · L16 The screen for the same or not (M) ← L10, L15
- [ ] DN-79 · L17 Delete a lead for good (M) ← L15
- [x] DN-80 · L18 Forgotten after two months (M) ← L17
- [ ] DN-81 · L19 Leads without a connection (S) ← L2, L12, L16, L17

### Checkpoint C: nothing mixed, nothing left behind (owner: 10 minutes)
- [ ] Join and take apart, delete, and the 60 and 30 days proven by DB tests on Neon
- [x] A security review by a separate agent (`agent-skills:security-auditor`) of deleting,
      hashes and strangers' text, its findings fixed (DN-91; the low ones that are left: DN-92)

### Phase 4: Done
- [ ] DN-82 · L20 Acceptance: the 13 criteria, live, on the phone (M) ← L6, L8, L13, L16, L18, L19

## For every task

1. **The drill** (the owner's words, 2026-12-25):
   1. Build with `/agent-skills:build` and any other skill the task needs, the test first.
   2. Before merging, simplify with `/agent-skills:code-simplify`, if needed.
   3. `/agent-skills:review` by a separate agent that didn't write it.
   4. Fix what the review finds.
   5. `/agent-skills:a11y` and `/agent-skills:webperf`, only if needed. Say at the start whether, and why.
   6. Ask the owner whether another round of review and fixes is needed, with a recommendation. Repeat
      until the answer is no.
   7. `/agent-skills:ship` before any deploy.

   `pnpm check:task` passes before each hand-over and after each round of fixes.
2. A new screen also gets `apple-design`, `emil-design-eng` and `find-animation-opportunities`, and
   the AI-slop detector, as foundation's screens did.
3. PRs of 300 lines or so, stacked where a task needs more than one; never over 1,000.
4. The owner's yes for each push, merge, deploy and production migration.
5. **Instrumentation:** every production feature task has an `Instrumentation:` acceptance criterion
   that names its events, asserted with `expectLogged()`, with ids and counts, never who a lead is:
   DN-64, DN-66 to DN-71, DN-73 to DN-81. Exempt: DN-63 (pure functions that DN-66 calls and logs),
   the prototypes (DN-65, DN-72), CI (DN-83). DN-82 checks every event live.
6. New traps go into `~/Projects/gotchas.md`.

## CI

It is there since foundation and needs no second setup: every PR, stacked ones too, runs all of
`pnpm check:full` in parts, and `main` takes no merge without the `constraints` check. The new
module's tests are found by the patterns that exist (`src/**/*.test`, `*.browser.test`, `e2e/`,
`test/db/`), its boundaries come from the capability map, its folders for the mutation test join the
list in the task that makes them. One gap: the DB tests run on every PR but don't block a merge. L0
closes it.

## Checked against CONSTRAINTS.md and for observability (2026-12-25)

| Rule | Where the plan meets it |
|---|---|
| Floor, coverage, boundaries, secrets, PR size | each task: `check:task`, small PRs, the hooks |
| Mutation 70% | `identity` (L1), `status` (L5), `join` (L15), `forget` (L17, L18) |
| JavaScript, axe, contrast as drawn | each task with a screen; new routes in `e2e/screens.ts` (L7, L11) |
| Lighthouse | `/leads` is measured from L7 on, beside Today and the sign-in page |
| Dependencies, code scan | CI; `tldts` is the only new one (L1) |

What somebody asks when something is wrong, and what answers:

| Question | Answer |
|---|---|
| Do the sources still bring leads, and what is refused? | `leads.sightings.recorded`: new, known and refused, by source |
| Why did this lead move, join or go? | `leads.lead.moved`, `.joined`, `.taken-apart`, `.erased`, `leads.move.refused`; its timeline |
| Does the forgetting run? | `leads.forget.finished`, the Jobs screen; a failure is a push with a runbook (L18) |
| Does a later module fall behind? | `leads.changes.read`: how many, how far behind (L6) |

No new alert: a failed job already sends a push, and that is what the owner would notice.

## Changes to the approved spec (approved 2026-12-25, in the spec now)

1. **The words of a search don't go into the address.** The spec puts them there. Cloudflare's logs
   and traces keep every address, so a person's name would land in them, against criterion 11. They go
   into the browser's history entry: back and reload still work, a copied link doesn't have them.
2. **More events in "Logged":** `leads.move.refused`, `leads.changes.read`, `leads.lead.updated`,
   `leads.note.saved` and `.removed`, `leads.question.asked` and `.refused`.
3. **`join` is tested by mutation too:** a mistake there mixes two strangers.

## Parallel tracks

One laptop, one heavy thing at a time: so one after the other. L2 and L3 can go before or beside L1
when something waits for the owner.

## Estimate

7 small and 14 medium tasks. Foundation's last medium ones (DN-22 to DN-25) took an agent 50 minutes
to 2.5 hours each to build, then review, fixes and CI. So **about 25 to 35 hours of agent work**, and
**about 2 hours of the owner's**: two prototypes, three checkpoints, the yes for merges and deploys.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Two different businesses joined as one | High | Only certain keys join; 60 pairs in L1; joins can be undone (L15) |
| A dismissed or deleted lead comes back | High | Locks, and DB races for each: moving (L5), recording and adding while deleting (L17), noting and recording while forgetting (L18); without the hash key it stops, it doesn't guess |
| Taking apart is not exact | High | The columns for it exist from L4 and L12, the fields from before in `lead_joins` (L15); field by field test in L15 |
| The list of shared platforms has a gap | Med | Then two pages of one platform would become one lead. The biggest platforms are in it from L1; a new one is one line and a test, and `sources-places` checks its first import for sites with many names before it hands them over |
| `/leads` has 6.8 kB of JavaScript left | Med | The screens load after the frame (L7, L11), as Jobs; `size-limit` in each PR |
| `src/server/jobs.test.ts` pins that one job starts in its hourly look | Low | `leads.forget` makes it two (L18): one exception row (W14), with the owner's yes and label, asked then |
| The mutation test outgrows its 10 minutes with four more folders | Med | Seen per PR; then one more part in the CI matrix, as for sign-in (DN-48) |
| `LEAD_HASH_KEY` lost or changed | Med | Forgotten leads could come back as new. Set once, as `BETTER_AUTH_SECRET` is: made by a command, seen by nobody; the runbook says so (L20) |
| 50,000 rows in a DB test are slow against Neon | Low | One `insert … select generate_series`, in CI only |

## The first night (the owner's answers, 2026-12-25, for that night only)

- Push, pull requests and merges are allowed when every CI check is green, `db` too, and the reviewer
  has nothing important left. No deploy, no production database, no label set by an agent.
- Review rounds repeat until clean, three at most; a task that isn't clean by then stays unmerged.
- The prototypes wait for the owner. Until then: what lies behind the screens (the procedures of L7 to
  L9 and L11 to L18), and both briefs.
- W14 is approved: `src/server/jobs.test.ts` expects two jobs in the hourly look (DN-80). Its label is
  the owner's.

## Open Questions (owner)

None.
