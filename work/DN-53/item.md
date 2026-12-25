---
id: DN-53
title: The Worker runs beside the database
phase: review
priority: medium
origin: DN-6
created: 2026-12-25T05:27:41Z
updated: 2026-12-25T05:27:41Z
---

A screen asks the database two to five times in a row, and the Worker doesn't run near it
(aws-us-east-1). Smart Placement was to move it, but says `INSUFFICIENT_INVOCATIONS`: one person's
traffic is too little, and it looks only at places that get traffic.

- [x] `placement: { region: "aws:us-east-1" }`, and the build carries it
- [ ] After the deploy: settings/get, account/get and the first page load measured against before
- [ ] After the deploy: the `cf-placement` header says `remote-…`, and `cf-connecting-ip` is still
  the visitor's (every rate limit counts by it): a limit used up on one network leaves another one
  alone
