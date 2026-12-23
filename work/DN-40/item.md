---
id: DN-40
title: Going back puts focus on the row you came from
phase: backlog
priority: medium
origin: DN-14
created: 2026-12-23T09:47:51Z
updated: 2026-12-23T09:47:51Z
---

From the accessibility audit before the shell's first deploy (best practice, not a WCAG failure).
Going back puts the scroll where it was, but focus on the screen's name, so the next Tab starts at
the top again. It hardly matters on today's short pages; on a long list of leads it does. When you
go back, focus the link to the page you just left, if it is still there
(`src/components/shell/focus.ts`, `focusOnNavigation`). Do it before Leads has a list.
