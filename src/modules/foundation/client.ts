// The foundation module for the screens of other modules (ADR 0015): the
// browser's door, beside index.ts (server) and contract.ts. A screen's code
// (`ui/`) comes in here and nowhere else. What isn't named is foundation's own.
export { type Refused, tooManyTries } from "./ui/auth-call"
export { connection, OFFLINE, OFFLINE_WHY } from "./ui/connection"
export { DidNotLoad } from "./ui/did-not-load"
export { errorReporter, toReport } from "./ui/error-reporting"
export { focusField } from "./ui/form"
export { unlessGoing } from "./ui/leaving"
export { listeners } from "./ui/listeners"
export {
  leaveSignedOut,
  type PageHost,
  staysFor,
  watchPage,
} from "./ui/page-watch"
export { apiOf, type Got } from "./ui/rpc-call"
