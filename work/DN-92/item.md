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

## Acceptance criteria

- [ ] Each one is fixed with a test, or is a known limit in SPEC-leads.md

## Verification

- [ ] pnpm check:task
