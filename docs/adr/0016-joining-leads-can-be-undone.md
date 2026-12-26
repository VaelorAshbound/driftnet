# ADR 0016: Joining two leads can be undone

Status: accepted (DN-77, 2026-12-26)

## Context

The owner joins two leads that are the same, and can be wrong. Taking them apart must give back what
each had, field by field, also when more leads were joined after them, and must keep what the owner,
a module or a source did in between.

## Options

1. **Work it out again** from the sightings. They don't know what the owner changed: a status, a
   corrected website.
2. **A log of every change**, replayed without the join. Exact, but every write in this module and in
   later ones has to log, for good, for something the owner does a few times a year.
3. **Keep the joined lead's row, and what the one that stayed had until then.** **Chosen.**

## How

- The joined lead's row stays as it was, and points to the lead that stayed (`merged_into_id`). No
  list shows it. Its id keeps working.
- `lead_joins` has one row for each join: into which lead, and what that one had before.
- Each key, sighting, note and event moves, and remembers whose it was (`came_with_id`).
- Taking apart compares three things: what the lead shows now, what it showed right after the join,
  and what it would show without it. What nobody touched goes back; what changed since stays
  (`join/merge.ts`, tested with any joins in any order).
- What a source says of a joined lead's item is written on its own row too, so it goes along.
- **Everybody locks the older lead first.** The one that stays is always the older one, so whoever
  holds it may lock those in it, and two never wait for each other. Not the smaller id: an id is made
  a moment after `created_at`, so the two orders can differ.

## Consequences

- A status that the owner changed and then set back looks untouched, and goes back with the join.
- A new column that both leads can have must be thought of in `Shared` (`join/merge.ts`) and in
  `lead_joins`.
- A joined lead costs its row for as long as the lead that stayed is there.
