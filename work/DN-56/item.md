---
id: DN-56
title: The account tests get an app of their own
phase: review
priority: medium
created: 2026-12-25T08:23:12Z
updated: 2026-12-25T08:23:12Z
---

An end-to-end run was red by luck (#192, #193, #194): the account tests change the password, which
signs every other browser out. The next file on the same app then began signed out, and waited on
the sign-in page, which is never idle (Turnstile), until its time was over.

- [x] The account tests run in a worker, so with an app, of their own
- [x] Shown with one worker: account, then settings: red before, green after
