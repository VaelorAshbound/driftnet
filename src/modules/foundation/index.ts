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
export { guardConsole } from "./console-guard.ts"
export { openToAll, ownerOnly, type RpcContext } from "./api/access.ts"
export { sharedError } from "./api/errors.ts"
export { foundationRouter } from "./api/router.ts"
export { createRpcHandler, type RpcRouter } from "./api/rpc.ts"
export type { AuthConfig } from "./auth/auth.ts"
export { handleAuth } from "./auth/handle.ts"
export { tellOwner } from "./auth/notice.ts"
export type { Notice } from "./mail/messages.ts"
export { sendMail, type Mailer } from "./mail/send.ts"
export {
  hasSessionCookie,
  waitsForCode,
  waitsForPasskey,
} from "./auth/cookie.ts"
export { passkeyRows } from "./auth/passkey.ts"
export { readSession, type SessionCheck } from "./auth/session.ts"
export { timedFetch } from "./http/fetch.ts"
export { type AiAccess, type AiTask, defineAiTask } from "./ai-spend/define.ts"
export { type Bill, recordSpend } from "./ai-spend/bills.ts"
export { tellCapNear } from "./ai-spend/cap-near.ts"
export { visible } from "./ai-spend/clean.ts"
export { reconcileSpend } from "./ai-spend/reconcile.ts"
export { type AiAnswer, runAi } from "./ai-spend/run.ts"
export {
  isPushEndpoint,
  sendPush,
  type PushPayload,
  type PushSender,
  type PushSubscriptionJson,
  type SendOptions,
  type SendOutcome,
  type VapidKeys,
} from "./push/send.ts"
export { tellJobFailed } from "./push/job-failed.ts"
export { notify, type Notification, type Notified } from "./push/notify.ts"
export { quietSummary } from "./push/summary.ts"
export { DbQueryError, SLOW_QUERY_MS, timedQuery } from "./db.ts"
export { claim, type Claim, type Intent } from "./idempotency/claim.ts"
export { cleanUp } from "./jobs/clean-up.ts"
export {
  defineJob,
  type Job,
  type JobContext,
  type JobDefinition,
  type JobMessage,
  type JobOutcome,
  type JobRunId,
  type JobsDeps,
  type RunnerDeps,
} from "./jobs/define.ts"
export { enqueue, type Enqueued } from "./jobs/enqueue.ts"
export { runMessage } from "./jobs/run.ts"
export type { Schedule } from "./jobs/schedule.ts"
export { tick } from "./jobs/tick.ts"
export { readSettings } from "./settings/settings.ts"
export type { Offer, SectionName, SectionValue } from "./contract.ts"
export {
  MODULE_IDS,
  PERSONAL_DATA,
  checkInventory,
  type Inventory,
  type ModuleId,
  type PersonalTable,
} from "./personal-data.ts"
