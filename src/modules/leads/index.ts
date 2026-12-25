// The leads module for other modules and the Worker entry (SPEC-leads L1:
// import only `#/modules/leads`).
export type { LeadId, LeadStatus } from "./schema.ts"
export {
  type Facts,
  type LeadKind,
  type Sighting,
  type SightingFields,
  SightingInput,
  type Source,
} from "./record/sighting.ts"
export {
  type LeadsAccess,
  type LeadsDeps,
  type Recorded,
  recordSightings,
} from "./record/record.ts"
export {
  type Lead,
  readLead,
  readSightings,
  type StoredSighting,
} from "./record/read.ts"
export { readLeadChanges } from "./record/changes.ts"
export { type LeadMove, type Moved, moveLead } from "./status/move.ts"
export {
  addLeadEvent,
  type EventAdded,
  type LeadEventInput,
} from "./status/events.ts"
