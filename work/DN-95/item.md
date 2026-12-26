---
id: DN-95
title: A member's page at /users/ isn't the whole site
phase: backlog
priority: high
parent: DN-62
origin: DN-92
created: 2026-12-26T09:32:15Z
updated: 2026-12-26T09:32:15Z
---

## Description

`siteKey("https://social.example/users/one")` is the site `social.example`: as a lead's website it
is that lead's identity. Two members of one server are one lead, and after a request by one of them
nobody else on that server can come any more. `social.example/@one` is read as a page already.
Found by the review of DN-92, older than it.

Before the first deploy with leads: until then no hash is kept anywhere, so what `siteKey` says may
still change.

## Acceptance criteria

- [ ] `/users/<name>` on a site that isn't on our list is that member's page, as `/@<name>` is
- [ ] Two members of one server are two leads, and a request by one keeps no other out

## Verification

- [ ] pnpm check:task
