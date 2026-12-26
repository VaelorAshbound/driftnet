# DN-72, run 6: a lead's page, and "Is this the same?"

Brief for `/prototype`, after run 5 is chosen. Read with: `AGENTS.md`, `CONSTRAINTS.md`,
`docs/design/tokens.md`, `SPEC-leads.md` (sections 1 to 4, contract L2), ADR 0014 and 0016,
`docs/design/screens.md` sections 1 and 5, and `wi show DN-72`.

## The one thing

One lead, `/leads/<id>`. The owner comes from the list ("tell me more before I decide"), or later from
a reply or a push ("who was this again?"). So the top answers two questions in one look: **who is it,
and where do we stand?** Below it: what they wrote, what happened, what I noted.

The second screen is a small one that must not go wrong: **two leads side by side, are they the same?**

The look is decided (tokens, runs 1 to 5). The page has the top bar of the pages under More: back
arrow and the lead's name. Variants differ in **what the page is built around**.

## Variants: 3, each a different answer to "what is a lead?"

| Name | Axis | Idea |
|---|---|---|
| Profile | Who | Name, site, place and status on top; then sections, each with its newest item: What they wrote, Notes, History. The sections open in place. Calm, and the same for every lead. |
| Story | What happened | One timeline of everything, newest first: found on the map, posted this, you noted, you wrote, they answered. A note is written at its top, like a message. Status changes are lines in it. |
| Post first | What they need | The newest post in full, large, with its source and age; who they are is a quiet strip above it. Best for people who asked for something; weaker for a bakery from the map, which wrote nothing. |

If two end up too close, cut one and say so. The status and its next step (Save, Dismiss, "I wrote to
them") stay reachable with the thumb in every variant.

## States

Picker per PICKER.md, plus `page=lead|same`, `state=…` (one value per item) and
`theme=light|dark|system`. Route: `/prototypes/lead`.

### The lead

1. **Loading**: a skeleton; the name from the list is there at once.
2. **Ready**: a business with a site, category, place, three sightings, two notes, a timeline.
3. **Almost nothing**: added by hand with only a name. Each empty part says what would fill it.
4. **A person**, by profile, without a site: "No website yet, add one".
5. **A long one**: a post of 20,000 characters (shortened, "Show all"), 100 notes, 60 sightings ("Show
   older").
6. **Status**: the seven of them, and changing it. Two taps at most, from any to any. "Contacted" says
   what it means: "You wrote to them yourself", so that nothing writes to them as if it were the first
   time.
7. **Contacted by Driftnet**: any status can still be chosen, but "Driftnet wrote to them on 3 December"
   stays, whatever the status says. And **changed on another device**: the status as it is now.
8. **Leaves in 5 days**, with Save beside it.
9. **What they wrote**: each with its source, its day and a link to the original. As text, with its line
   breaks, never as HTML.
10. **The timeline**: status changes, events of other modules with a link to them, one that this version
    doesn't know (its title is enough).

### Notes

11. **Write**: a field that grows; saving, saved. **Edit**; **changed on another device**: theirs beside
    yours, "Use theirs" or "Keep mine", as in Settings.
12. **Remove**: gone at once, Undo in its place. For good after a day.
13. **Full** (100 notes), **too long** (5,000 characters), **left with something unsaved**.

### Edit

14. **Name, website, business or person**, in the sheet. Not valid; saving; `CONFLICT` as in Settings.
15. **Another lead has this website**: "Larkhaven Bakery has this website. Are they the same?", which
    leads to state 20 with that one.
16. **They asked to be deleted**: that website can't be given to a lead.

### Joined, gone, deleted

17. **Joined with others**: "Also: Larkhaven Cafe, joined 3 days ago", with **Take apart** beside it.
    No question first, but **Undo right after it**, which joins them again: Driftnet never asks about
    these two a second time, so a wrong tap has no other way back. Then a word on what stays: what
    came since.
18. **An old address of a joined one**: opens the lead that stayed, and says so once.
19. **Gone**: "This lead is gone", because it was deleted or left by itself. Two ways on: the list,
    or "Add a lead". The same page when it goes while you look at it.
20. **Delete for good**: at the very end. Asks once, says what goes, and has one choice, **"They asked
    for it"**, with its effect in plain words: "Nobody can add them again, not even you."
    A lead known only by a typed name can't be recognised again: there it says so. Without it: "No
    search brings them back. You can add them again." The most careful place in the app.
    With "They asked for it", **their other leads**: "Larkhaven Cafe has the same email. Delete it
    too?", each with its own choice and none chosen for you; found none, which isn't "there is
    none"; many (20, and that there are more, which come once some of these are deleted); still
    looking; couldn't look (you can delete this one all the same, and it says what it doesn't know).

### Is this the same?

21. **Two side by side**: name, site, where they were found, a line of the newest post. What matches is
    marked and named ("Same profile", "Same name"). **Same** and **Not the same**. On a phone the two
    are over or beside each other: this is the part to get right.
22. **Which one stays**: the older one; say what the other gives it. Both have a site: which one shows?
23. **Up to five questions** on one lead: one after another, "1 of 3".
24. **Only the name matches**: weak, and it says so ("Two can share a name").
25. **Answered**: Same → the lead that stays, with "Joined. Take apart" for a while. Not the same → the
    next question, or back. Never asked again.
26. **The other one is gone meanwhile**, or was joined on another device.

### Everywhere

27. **Offline**: all that was loaded, with its age; every change is off, with the reason.
28. **Load failed**: run 1's error card with the request id.

**Wide (from 1024px):** main column for what they wrote and the timeline; the side column for who they
are, status and notes. The two leads stand side by side.

**Idea to keep or cut: "What we know", in one sentence** made from the fields, without AI: "A bakery in
Canada, seen on the map and on Hacker News, last 3 days ago." It reads faster than six labels.

## Rules (runs 1 to 5 hold; these add to them)

- **Marked is never only a colour**: matches carry an icon and a word.
- **Confirmation** only for Delete for good. All else acts at once, with Undo or a way back.
- **A name can be long, or in another script**: the top bar takes two lines, as it does now.
- **Links** open in a new tab and say which site.
- **Motion**: into the page and back slides as everywhere. When two become one, one short move may show
  it; under reduced motion only a fade.
- **Data**: made up only, as in run 5. The same leads, so the two runs fit together.
- **Dev only**: `/prototypes/lead`, `notFound` outside DEV, unique strings in `PROTOTYPE_MARKERS` and
  the 404 loop, assets in `-shell/`.

## Verify before showing me

Run 5's list on both pages. The keyboard-only walk: change the status, write, edit, remove and undo a
note, answer two questions, take one apart, delete one for good.

## Hand back

- The picker's URL and keys; the variant table (when right, its cost).
- A draft `screens.md` section 6: each state and what feeds it: `lead.get`, `lead.sightings`,
  `lead.timeline`, `lead.setStatus`, `lead.update` (`saved`, `website-taken`, `deleted-on-request`),
  `lead.alsoTheirs`, `lead.erase`, `note.save`, `note.remove`, `same.join`, `same.refuse`, `same.takeApart`.
- Gaps between the choice and contract L2, listed, not decided here. Likely: `lead.get` answers an old
  id with the lead that stayed, and the page sees it by the other `leadId`; the row of a question has one
  line of the other lead and no category or place; one mixed timeline (Story) needs notes, sightings
  and events paged together, which are three lists now; `contactedAt` doesn't say who set it, so
  state 7 can't tell Driftnet's message from the owner's own yet.

## Open questions for the owner

1. **Both have a website: may you choose which one shows?** Recommended: **no, the older one's**, and
   Edit changes it. Fewer questions at the moment of joining.
2. **"Not the same", said while two are joined, then taken apart: does it count for both?**
   Recommended: **yes, for both**. Today it stays with the lead that stayed.
3. **The sentence "What we know"?** Recommended: **keep**.

## Out of scope

- Writing to them, their replies, audits and scores: their own modules, which add events and parts.
- Joining two that Driftnet didn't ask about, from a list. By hand it goes through Edit (state 15).
