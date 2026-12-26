---
id: DN-96
title: The db job fails on a second error of a connection that was cut off
phase: backlog
priority: medium
origin: DN-94
created: 2026-12-26T09:32:15Z
updated: 2026-12-26T09:32:15Z
---

## Description

CI's `db` job failed once (#254) with all 72 tests passed: an unhandled `08P01 server conn crashed?`
after "one that takes over 30 seconds is stopped" in `test/db/leads-changes.test.ts`. The test hears
only the first error of the connection that the database cuts off (`client.once("error")`).

## Acceptance criteria

- [ ] A second error of a connection that was cut off on purpose doesn't fail the run; any other still does

## Verification

- [ ] pnpm test:db
