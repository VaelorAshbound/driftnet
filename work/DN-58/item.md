---
id: DN-58
title: The deploy leaves out part of the jobs' code
phase: review
priority: high
created: 2026-12-25T09:31:52Z
updated: 2026-12-25T09:31:52Z
---

The deploy of 75eccaa was refused (Cloudflare 10021); the live version stayed as it was. Void
builds queues/ and crons/ on their own and copies one file into the Worker. With the AI SDK in the
jobs (DN-24) that build made three.

- [x] Seen to fail: the Worker put together as the deploy does it, started in workerd
- [x] One file, through our patch of Void, and a test that it stays so
- [ ] Deployed
