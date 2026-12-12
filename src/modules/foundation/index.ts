// Server-side API of the foundation module for other modules and the Worker
// entry (SPEC-foundation C0: import only `#/modules/foundation`).
export {
  currentLogContext,
  log,
  setLogDebug,
  withLogContext,
  type EntryPoint,
  type EventName,
  type LogContext,
  type LogLevel,
} from "./log.ts"
export { handleWithRequestContext } from "./request-id.ts"
export { timedFetch } from "./http/fetch.ts"
export { DbQueryError, SLOW_QUERY_MS, timedQuery } from "./db.ts"
export {
  MODULE_IDS,
  PERSONAL_DATA,
  checkInventory,
  type Inventory,
  type ModuleId,
  type PersonalTable,
} from "./personal-data.ts"
