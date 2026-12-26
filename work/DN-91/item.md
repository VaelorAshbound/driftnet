---
id: DN-91
title: Who was deleted stays away, however they are written
phase: build
priority: high
origin: DN-62
created: 2026-12-26T06:37:57Z
updated: 2026-12-26T06:37:57Z
---

## Description

The security review of the leads module (checkpoint C) found nothing critical or high, and three medium findings:

1. Somebody who asked to be deleted comes back under another spelling of the same address: `one.example/@one` for `one.example`, `instagram.com/larkhaven/reels` for `instagram.com/larkhaven`, `tumblr.com/larkhaven` for `larkhaven.tumblr.com`, a link to an account's page for the account itself.
2. An item that is known already brings back a site that was deleted or dismissed.
3. A long name made of combining marks takes seconds to read.

And smaller ones: capitals in an account's name, a short link that becomes another lead's website, a name of letters that nobody sees.

What a site is recognised by (`siteKey`) stays as it is. The other spellings are only looked for, and only for who asked.

## Acceptance criteria

- [ ] Every spelling above is refused by a source, by the form and as another lead's website, for who asked; without a request nothing changes (tested)
- [ ] An item that is known and now names a deleted or dismissed site that no lead has is refused; when a lead has it, it isn't (tested)
- [ ] 200,000 combining marks are read in less than half a second (tested)
- [ ] The three smaller ones (tested)
- [ ] The spec says it

## Verification

- [ ] pnpm check:task
- [ ] The security review looks at it again

## Files

- src/modules/leads/identity/spellings.ts, forget/, record/
- src/lib/readable.ts
