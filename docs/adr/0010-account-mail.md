# ADR 0010: Account mail goes out with one fetch, and changing the email is ours

Status: accepted (DN-19, 2026-12-24)

## Context

The owner can lose a password, change it, change their email, and should hear when somebody else
does. That needs mail (Resend, our stack's choice) and links in it. Better Auth has flows for all
of it.

## Options

**Sending**

1. The Resend SDK with react-email. Two dependencies and a renderer in the Worker, for one `POST`
   and eight short mails.
2. `timedFetch` and React's own `renderToStaticMarkup`. **Chosen.** Every call is timed and logged
   like our other ones, a second try carries the same idempotency key, and the look is one
   component with a style on each tag, which is what react-email comes down to. If mails to leads
   (outreach) need more than this, react-email comes in there.

**Changing the email**

1. Better Auth's `changeEmail`. Its links hold a signed token: nothing can end one before its hour
   is over, neither Cancel nor a new password, the page can't say that a change is waiting, and it
   is opened with `GET`, so the token is in the address and a mail scanner that opens links confirms
   by itself.
2. Our own, on rows in `verifications`. **Chosen.** A link is a random token whose hash is kept: it
   works once, a new one ends the last, Cancel and a new password end it too. The old address says
   yes first, then the new one.

**Links**

Every link opens a page of ours with the token behind the `#`, and a button there sends it in a
`POST`. Better Auth's reset endpoint takes it that way already.

## Consequences

- A thief with the open app can't move the account to their own inbox: it needs a sign-in of the
  last 15 minutes, and the link in the old inbox. Nor can they use up the day's mails with it, and
  so silence the notices: five an hour.
- Who loses the old inbox can't change the email in the app. The owner has the database: the
  runbook `docs/runbooks/sign-everyone-out.md` is for that.
- Without `RESEND_API_KEY` and `MAIL_FROM` no mail goes out: the log says `not-set-up`, and the page
  says that the mail couldn't be sent. A stranger's request for a reset gets its usual answer.
