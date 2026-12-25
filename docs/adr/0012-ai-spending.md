# ADR 0012: What AI may cost is set aside before it is asked

Status: accepted (DN-24, 2026-12-25)

## Context

Jobs ask models through OpenRouter while nobody watches. The owner sets how much a month may cost,
and nothing may pass that: not twenty calls at once, not an answer that makes no sense, not a
Worker that dies before it could say what the call cost.

## Options

1. **Look, ask, write down.** All that look at the same moment see the same room, and a call that
   dies is never written down.
2. **Only OpenRouter's limit on the key.** The last wall, and it stays. But it knows no tasks,
   can't be seen or changed in the app, and turns a full month into errors.
3. **Set the worst case aside first, settle after.** Each task says what it costs at most; its
   length in and out is bounded, so that is a real number. **Chosen.**

## How

- One row per call in `spend_entries`: `held`, then `settled` with the real cost, or `unknown`.
  Held and unknown count as the most they could be.
- **`spend_reserve` is a function in the database.** Setting aside takes a lock, a look and an
  insert. From the app that is five trips with everybody else in line: with 0.26 s a trip, twenty
  callers took over 10 seconds, the longest a query may take. In the database it is one trip and
  the lock is held for milliseconds.
- **Money is in millionths of a dollar in this table**, whole numbers. Most calls cost far less
  than a cent; rounded to cents, a thousand of them would be free or cost ten dollars. What leaves
  the module is cents, rounded up.
- The AI SDK doesn't try again by itself (`maxRetries: 0`): that would be a call that nothing was
  set aside for. A job tries again, with a new reservation.
- The cost is read in `onStepEnd`, before the answer is parsed. A refusal (4xx, but not 408) is
  free. Everything else without an answer is `unknown`.
- **Unknown costs** are found out by subtraction. OpenRouter can only say what a call cost when we
  have its id, and a call that got lost has none. But any key may ask what it has used this month
  (`GET /api/v1/key`). What is in that number and not in ours is what the unknown ones cost: too
  much rather than too little. A number below ours is about something else (a new key, a month that
  just turned), and then they stay at their worst case. The hourly look starts this when there is
  something to find out, once a day at most. It works within a month: one lost after the last look
  of a month stays at its worst case.
- **The same key gives the same answer for a week**, so a job that failed after its call doesn't
  pay twice. Kept is what the model said, as escaped text: Postgres refuses some characters a model
  can say, and what a task made of it can't be read again. When the note can't be written, twice,
  the caller gets its answer all the same and the worst case counts; asked again later, that one is
  paid twice. The answer can be personal (a draft to somebody): it is in the inventory, and the
  nightly clean-up takes it.
- Caps are read field by field. What can't be read is $0.
- Strangers' words are cleaned of characters nobody sees, cut to size, and put between marks with a
  random name, another for each call, so that nobody can write the end of their own part. That
  makes it harder to give the model orders, not impossible: what it answers is parsed, and nothing
  it says is done without the owner.
- Only providers that neither keep nor learn from what we send (`data_collection: "deny"`), and
  none whose output alone could cost more than the worst case (`max_price`). There is no such limit
  on the input: we count characters, they count tokens.

## Consequences

- This key is for Driftnet alone. Anything else that uses it makes unknown calls look as expensive
  as they could have been.
- Replace the key on the first of a month, or look at the unknown calls after it: a new key's
  number starts at nothing. As long as it is below what we know of, they stay at their worst case.
  Above that, what they cost before would be missing from it.
- Naming a costlier model in the settings makes a task's `worstCaseCents` too small. A dearer
  output is refused by `max_price`; for a dearer input the real cost is counted, and
  `spend.reservation.exceeded` says so.
- A job that calls a model needs four attempts to outlast a call whose Worker died (7 minutes).
- A change to `spend_reserve` is a migration.
