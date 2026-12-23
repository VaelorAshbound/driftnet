---
id: DN-39
title: "Server log: no raw errors, better redaction, reports for a long-open app"
phase: backlog
priority: high
origin: DN-14
created: 2026-12-23T07:13:15Z
updated: 2026-12-23T07:13:15Z
---

Found by the review of DN-14 T5, already there before it:

- A component that crashes while the server draws it, an error in `head()` and a call to an
  unknown server function are printed by TanStack Start itself, raw: not redacted, no
  request id. A crash while drawing also answers 200 with an empty body until the browser
  takes over, and never logs `foundation.page.failed`.
- `src/lib/redact.ts` keeps `password=...` and `api_key: ...` as they are, and the logger
  drops an error's `cause`.
- A page sends 5 error reports in its whole life. In the installed app, open for days,
  later error cards show no id.

Do it before the first screen that loads real data.
