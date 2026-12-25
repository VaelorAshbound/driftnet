---
id: DN-53
title: The Worker runs beside the database
phase: backlog
priority: medium
origin: DN-6
created: 2026-12-25T05:27:41Z
updated: 2026-12-25T05:27:41Z
---

Every trip to the database takes about 180 ms: the Worker runs near the owner, the database is in
aws-us-east-1. Smart Placement was to move it, but says `INSUFFICIENT_INVOCATIONS`: one person's
traffic is too little, and it looks only at places that get traffic.

- [x] `placement: { region: "aws:us-east-1" }`, and the build carries it
- [ ] After the deploy: settings/get, account/get and the first page load measured against before
  (settings/get 550 ms, account/get 915 ms, jobs/list 740 ms, on the server)
