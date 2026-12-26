---
id: DN-92
title: The smaller findings of the leads security review
phase: backlog
priority: medium
origin: DN-91
created: 2026-12-26T06:40:43Z
updated: 2026-12-26T06:40:43Z
---

## Description

Found by the security review of leads, all low, and not fixed with DN-91:

1. Deleting on request leaves another lead that has the same address or account: `lead.erase` should say which ones do, so that the owner can delete those too. Changes the contract.
2. An account's earlier `profile.url` isn't remembered when its source changes it.
3. A page that names nobody (`doordash.com/store/…`) can be added again after a request.
4. A form that is sent again after 30 days adds a lead that was deleted meanwhile. Needs an answer of its own in the contract.
5. The app's database role may delete tombstones `on-request`; a trigger could refuse that. Needs a migration.
6. Rare spellings that still come in after a request: `open.substack.com/pub/lark`, `sites.google.com.` with a dot, `m.one.example/@one`, `one.example/users/one`, a company's page and the profile `linkedin:lark`, and two steps at once (`tumblr.com/lark` after `bsky.app/profile/lark.tumblr.com`), `youtube.com/lark` after `youtube.com/@lark`, `patreon.com/fr/lark` after `patreon.com/lark`.
7. Who asked is only remembered by what is theirs for sure. After a request for a lead that shows `t.me/s/lark` or `patreon.com/en-US/c/lark/posts`, `t.me/lark` or `patreon.com/lark` still comes in.
8. Names drawn as nothing with U+1D159, U+13441 or U+FFFC are still accepted.

## Acceptance criteria

- [ ] Each one is fixed with a test, or is a known limit in SPEC-leads.md

## Verification

- [ ] pnpm check:task
