// Who may call a procedure (SPEC-foundation C1). Every module builds all of
// its procedures from one of these two, before anything else:
//   implement(contract).$context<RpcContext>().use(ownerOnly)
// test/access.test.ts fails for a procedure in the app that has neither.
import { os } from "@orpc/server"
import type { ResponseHeadersPluginContext } from "@orpc/server/plugins"
import type { AuthDatabase } from "../auth/adapter.ts"
import type { SessionCheck } from "../auth/session.ts"
import type { RunnerDeps } from "../jobs/define.ts"
import type { Mailer } from "../mail/send.ts"
import { sharedError } from "./errors.ts"

/** What each call brings along (src/server/api.ts). */
export type RpcContext = ResponseHeadersPluginContext & {
  /** To count a stranger's calls by; never logged. */
  requestIp: string | undefined
  db: AuthDatabase
  readSession: () => Promise<SessionCheck>
  mailer: Mailer
  /** Where the app is, for the links in its mails. */
  origin: string
  /** BETTER_AUTH_SECRET: opens what the sign-in's tables keep locked. */
  secret: string | undefined
  /** The background jobs, their queue, and what reaches the phone. */
  jobs: Omit<RunnerDeps, "db">
  /** Whether this caller may go on: a few calls a minute per address. */
  mayTry: () => Promise<boolean>
}

const base = os.$context<RpcContext>()

/** Nobody but the owner. Runs before the input is looked at, so a stranger
 *  doesn't even learn what would fit. */
export const ownerOnly = base.middleware(async ({ context, next }) => {
  const { session, cookies } = await context.readSession()
  for (const cookie of cookies) context.resHeaders?.append("set-cookie", cookie)
  if (!session) throw sharedError("UNAUTHORIZED")
  return next({ context: { owner: session } })
})

/** Anybody, on purpose: what it answers is public. */
export const openToAll = base.middleware(({ next }) => next())
