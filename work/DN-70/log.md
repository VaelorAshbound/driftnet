### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:40:12Z
phase: backlog -> build

### 2026-12-25T23:40:12Z
Server side first (the buttons wait for the prototype): lead.setStatus; the owner may go anywhere, from the version they saw; the same status again changes nothing. moveLead and setStatus share the lock and the write (status/move.ts). Each move of the owner is a line in the timeline, too. foundation: sharedError is exported, and AuthQueries knows Drizzle's with (types only).
