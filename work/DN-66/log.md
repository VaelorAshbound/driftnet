### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T22:44:02Z
Built on feat/dn-66-record. Decisions: (1) one transaction for each sighting, two unique indexes decide a race, who comes second starts over (5 tries). (2) Look-up and last writes are one statement each: others wait for a lead as long as one records it. (3) LeadsAccess and Source are types and an argument here; src/server puts the real ones together with the first procedure that needs them (DN-69: sources, DN-79: hash key and its check), since nothing in the app calls recordSightings yet. (4) In test/db/leads.test.ts the limit of a query is 50 s: twenty calls stand in one line there.
