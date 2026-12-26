---
id: DN-94
title: Sixty days for a new lead, thirty after a dismissal
phase: done
priority: high
origin: DN-80
created: 2026-12-26T07:56:01Z
updated: 2026-12-26T08:32:25Z
---

## Description

Owner, 2026-12-26: 90 days is a lot. A new lead goes 60 days after it was last seen, a dismissed one 30 days after the dismissal, whenever it was seen. Before, one dismissed by a wrong tap could go the same night.

Also the owner's: "Not the same", said while leads are joined, counts for each of them after they are taken apart.

## Acceptance criteria

- [x] New: there on day 60, gone a day later; "Leaves in" counts to day 60 (tested)
- [x] Brought back, or no longer saved: all 60 days again (tested)
- [x] Dismissed: there on day 30 after the dismissal, gone a day later, however long ago or recently it was seen (tested)
- [x] Dismissed again, the days start again; joined, the later dismissal counts; taken apart, both stay another 30 or 60 days (tested)
- [x] "Not the same" said to a joined lead holds for each one after taking apart (tested)
- [x] The spec, the runbook, the briefs and ADRs say the new numbers

## Verification

- [x] pnpm check:task (but for the three lines of W15)
- [x] pnpm test:db (leads)
