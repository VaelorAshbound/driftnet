# DN-65, run 5: the Leads list and Add a lead

Brief for `/prototype`. Read with: `AGENTS.md`, `CONSTRAINTS.md`, `docs/design/tokens.md`,
`SPEC-leads.md` (section 4 "Screens", contract L2), `docs/design/screens.md` section 1 and
`wi show DN-65`.

## The one thing

The **Leads** tab: everybody Driftnet found, newest first. The owner opens it on the phone, a few
times a day, for two minutes, with one hand. The question is always the same: **is this one worth my
time?** So the page has to make one decision fast, then the next one: Save, or Dismiss. Everything
else (search, filters, adding by hand) is there when needed and out of the way when not.

The look is decided (tokens, runs 1 to 4). The page renders inside the real frame: tab bar on the
phone, Columns from 1024px. Variants differ in **how you get through a pile of new ones**.

## Variants: 3, each a different answer to "how do I decide quickly?"

| Name | Axis | Idea |
|---|---|---|
| List | Scan | Rows in one column, about five on a phone's screen: name, website, where and when it was seen, one line of the newest post. Save and Dismiss stand at the end of each row. Fast for the eye, many at once, like a mail app. |
| Cards | Read, then decide | One lead a card, about two on a screen: more of the post (four lines), the site's address larger, two wide buttons at the bottom where the thumb is. Slower for each, but fewer taps into the lead's own page. |
| Days | A pile that ends | Grouped by the day they were found ("Today, 12"), each group with its count going down as you decide, and a small "All decided" when it is empty. New starts at the top group. It gives a finish line; the other two never end. |

If two end up too close, cut one and say so. A decided row leaves the New view in every variant: show
how it goes, and where Undo is meanwhile.

## Fixed beforehand

- An empty store shows **one centred card called "No leads yet" and no filters** (the shell's tests
  rely on both).
- **Nothing is swiped on a row**: sideways changes the tab. Buttons do it.
- The view and the source filter are in the address. The words of a search are not: they can be a
  person's name, and addresses end up in logs.
- Five views, always in this order: **New, Saved, In contact, Closed, Dismissed**, with counts.
- Text from strangers is text. A website opens in a new tab.

## States

Picker per PICKER.md, plus `state=…` (one value per item) and `theme=light|dark|system`. Route:
`/prototypes/leads`.

### The list

1. **Loading**: a skeleton in the shape of the rows.
2. **No leads yet**: nothing was ever found. The card says what will fill it, and offers "Add a lead".
3. **Ready**, New: rows of every kind that comes: a business with a site; one without a site ("No
   website yet"); a person by profile; one found in two places; a very long name; a name in another
   script; a post with no words.
4. **Each other view**: Saved, In contact (contacted, talking), Closed (won, lost), Dismissed. The row
   shows its status there, with an icon and a word, never by colour alone. In Dismissed the buttons
   are "Bring back", not Save and Dismiss.
5. **Empty views**, each with its own words. New: "All caught up", and when the next search is once a
   source exists. Saved: "Nothing saved yet". Dismissed: says that they go 30 days
   after you dismiss them.
6. **A question**: a row that may be the same as another one carries a small mark, "Same as another?".
7. **Leaves soon**: "Leaves in 5 days" in its last week. Saving it keeps it.
8. **Decided**: Save and Dismiss act at once. Undo is for the last one, and stays until the next one is
   decided. Three quickly after each other: only the third can be undone here; the others are found in
   Saved and Dismissed.
9. **Failed to save**: the row comes back, with why.
10. **Changed on another device**: "Already saved on another device", the row as it is now. **Gone
    meanwhile** (deleted on another device, or left by itself): the row goes, and says so once.
11. **Search**: by name or website, while typing; the found letters are marked. **Nothing found**: says
    what was searched and in which view, offers "Search everywhere" (goes through the views) and
    "Clear".
12. **Filter by source**: the sources by name, one or all. A filter with nothing offers "Clear filter".
13. **More**: the next page when you come near the end; at the end "That's all 128".
14. **New ones came while you read**: "3 new, Show" at the top. Nothing jumps under the finger.
15. **Offline**: the last loaded list with its age. Save, Dismiss and Add are off, with the reason.
16. **Load failed**: run 1's error card with the request id.

### Add a lead (the sheet)

17. **Open**: Website or name (one field that understands both is an idea to try), and a note.
18. **Added**: closes, with "Added" and a link to it.
19. **You have this one already**: with a link to it. The note went to that one; say so. When that one
    has 100 notes already, nothing is saved: what you typed stays, and the link leads to it.
20. **You dismissed this one once**: it is back, and it says so.
21. **They asked to be deleted**: it can't be added. Plain and short, no way round it.
22. **Not valid**: neither of the two; an address that isn't one; a note over 5,000 characters.
23. **Sending, failed, offline**: what you typed stays.
24. **Closed with something typed**: asks "Keep writing" or "Discard".

**Wide (from 1024px):** the list in the main column. The side column is free: search and filters
there, or a preview of the lead under the pointer. Show one idea.

**Idea to keep or cut: the keyboard, wide only.** J and K go up and down, S saves, D dismisses, Z
undoes, `/` searches. A pile of forty takes a minute. One line under the list says so, and every key
has its button too.

## Rules (runs 1 to 4 hold; these add to them)

- **Targets** at least 44px, Save and Dismiss far enough apart that a thumb doesn't hit the wrong one.
  Dismiss is quiet, not red: it is the most used button on the page.
- **After a decision** the focus goes to the next row, and a screen reader hears "Dismissed. Undo" once.
- **Motion**: a decided row leaves in under 200 ms and the rest close up; under reduced motion it only
  fades. No confetti.
- **Counts** use tabular figures and never make the views jump.
- **Large text** (200%): the row wraps, nothing is cut that can't be read elsewhere.
- **Data**: made up only. "Larkhaven Bakery", "Example Studio Ltd", "Jordan Sample", sites under
  `.example`, posts invented. Sources by plain names ("The map", "Hacker News", "Added by hand").
- **Dev only**: `/prototypes/leads`, `notFound` outside DEV, unique strings in `PROTOTYPE_MARKERS` and
  the 404 loop, assets in `-shell/`.

## Verify before showing me

Run 4's list, at 360, 400, 400×500 (keyboard), 768, 1024, 1280 and 1440:

1. `vp check` clean; `e2e/prototype.spec.ts` passes after `vp build`.
2. Console clean; axe 0 violations and 0 incomplete, both themes, phone and 1280, every state.
3. Pixel test for text on cards and the sheet: every pair at or above its floor.
4. `impeccable@4.13.11 detect` at 400x869 and 1280x800; findings fixed or explained.
5. A keyboard-only walk: decide three, undo one, search, clear, filter, add one that is known.
6. Screenshots of each variant at 400 and 1280, both themes, sent to me. Close every browser and
   server when done.

## Hand back

- The picker's URL and keys; the variant table (when right, its cost).
- A draft `screens.md` section 5: each state and what feeds it: `lead.list` (`view`, `search`,
  `sourceId`, cursor), `lead.overview` (counts, sources), `lead.setStatus` (`expectedVersion`,
  `CONFLICT`), `lead.add` (`added`, `known`, `was-dismissed`, `deleted-on-request`).
- Gaps between the choice and contract L2, listed, not decided here. Likely: "when the next search is"
  has no source yet (it comes with the first source module); nothing says how many a filter or a
  search found; "3 new" needs `overview` read again; a known lead with 100 notes is refused without its
  `leadId`, so state 19 has nothing to link to.

## Open questions for the owner

1. **After Save, does the lead open, or do you stay in the list?** Recommended: **stay**. Deciding is
   one job, writing to them another.
2. **Which view opens?** Recommended: **always New** from the tab bar; back from a lead returns where
   you were.
3. **The keyboard idea?** Recommended: **keep**.

## Out of scope

- A lead's own page and "Is this the same?": run 6 (DN-72).
- Scores and sorting by them: the `scoring` module.
- Deciding many at once with checkboxes: after real use shows that it is missed.
