### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:40:12Z
phase: backlog -> build

### 2026-12-25T23:40:12Z
Server side first (the buttons wait for the prototype): lead.setStatus; the owner may go anywhere, from the version they saw; the same status again changes nothing. moveLead and setStatus share the lock and the write (status/move.ts). Each move of the owner is a line in the timeline, too. foundation: sharedError is exported, and AuthQueries knows Drizzle's with (types only).

### 2026-12-25T23:56:17Z
Review round 1 by a separate agent: no fault in the code, one Required test gap, closed: a second lead stands first in every status test, and removing the where of the lock now fails them. Also taken: the time of the owner's move, and a race of eight devices on the dev branch (test/db/leads-status.test.ts 6/6: one wins, seven get CONFLICT).

### 2026-12-26T04:29:29Z
Server side merged as #225, after a separate review and with every CI check green. The screen waits for the prototype.
