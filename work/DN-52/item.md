---
id: DN-52
title: "Rule guard: a reworded rule needs the owner too"
phase: review
priority: medium
origin: DN-48
created: 2026-12-25T05:05:02Z
updated: 2026-12-25T05:10:24Z
---

The floor guard compared a rule's name and its numbers, so new words could empty a rule of
`CONSTRAINTS.md` in silence ("lockfiles and everything in src/ not counted").

- [x] A rule row or line whose words change is flagged as `rule-reworded`, also a typo's
- [x] An added rule or line needs the owner too: it can be an exception to another one
- [x] So are the lines between the rules; "Measured only" stays free
- [x] A tighter number alone still passes, a looser one is told as that
- [x] The owner's approval (`FLOOR_CHANGE_APPROVED`, or the PR label) lets it through
