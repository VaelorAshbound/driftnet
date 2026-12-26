import { Hono, type ErrorHandler } from "hono"
import { HTTPException } from "hono/http-exception"
import {
  createRpcHandler,
  type RpcContext,
  foundationRouter,
  type Mailer,
  type RpcRouter,
  type SessionCheck,
  tellOwner,
} from "#/modules/foundation"
import { type LeadsAccess, leadsRouter } from "#/modules/leads"
import { createAuthRoutes, type AskAuth, type AuthEnv } from "./auth"
import { clientErrors, type ClientErrorsEnv } from "./client-errors"
import { cspReports, type CspReportsEnv } from "./csp-reports"
import { createHealth, type HealthEnv } from "./health"
import { SOURCES } from "./leads"
import { API_NOT_FOUND } from "./not-found"
import { rateKey } from "./rate-limit"
import { createPushSpike, type PushSpikeEnv } from "./push-spike"

/**
 * Bugs go back up to the Worker entry (handleWithRequestContext), which logs
 * them redacted with the request id and answers the shared INTERNAL body.
 * Hono's own default would answer plain text and log nothing.
 */
export const apiErrorHandler: ErrorHandler = (error) => {
  if (error instanceof HTTPException) return error.getResponse()
  throw error
}

/** Every module's procedures, under its module id. */
export const createAppRouter = (hashKey: LeadsAccess["hashKey"]) =>
  ({
    foundation: foundationRouter,
    leads: leadsRouter({ sources: SOURCES, hashKey }),
  }) satisfies RpcRouter

/** Every binding a route under /api reads (void.config.ts). */
export type ApiEnv = {
  Bindings: AuthEnv["Bindings"] &
    ClientErrorsEnv["Bindings"] &
    CspReportsEnv["Bindings"] &
    HealthEnv["Bindings"] &
    PushSpikeEnv["Bindings"]
}

export type ApiDeps = {
  /** What the procedures ask. */
  db: RpcContext["db"]
  /** Runs `select 1` as the app role (src/server.ts; tests pass a fake). */
  pingDatabase: () => Promise<void>
  /** Answers what ./auth.ts lets through. */
  askAuth: AskAuth
  /** Whose session the request carries. */
  readSession: (
    request: Request,
    secret: string | undefined
  ) => Promise<SessionCheck>
  /** Mails to the owner. */
  mailer: Mailer
  /** The background jobs, and their queue. */
  jobs: RpcContext["jobs"]
  /** LEAD_HASH_KEY, read at each use. */
  hashKey: LeadsAccess["hashKey"]
  /** Tests pass procedures of their own. */
  router?: RpcRouter
}

/**
 * Everything under /api (src/server.ts sends it here): the typed API at
 * /api/rpc, and plain Hono routes with the shared error body from
 * SPEC-foundation.md C0: `{ "error": { "code", "message" } }`.
 */
export function createApi({
  db,
  pingDatabase,
  askAuth,
  readSession,
  mailer,
  jobs,
  hashKey,
  router = createAppRouter(hashKey),
}: ApiDeps) {
  const answerRpc = createRpcHandler(router)
  return new Hono<ApiEnv>()
    .basePath("/api")
    .onError(apiErrorHandler)
    .route("/health", createHealth(pingDatabase))
    .route("/client-errors", clientErrors)
    .route("/csp-reports", cspReports)
    .route(
      "/auth",
      createAuthRoutes(askAuth, (notice) => tellOwner(db, mailer, notice))
    )
    .route("/spike/push", createPushSpike())
    .post("/rpc/*", async (c, next) => {
      const { raw } = c.req
      const requestIp = c.req.header("cf-connecting-ip")
      const response = await answerRpc(raw, {
        db,
        requestIp,
        mailer,
        jobs,
        origin: new URL(raw.url).origin,
        secret: c.env.BETTER_AUTH_SECRET,
        async mayTry() {
          const key = rateKey(requestIp)
          return (await c.env.SIGN_IN_LIMITER.limit({ key })).success
        },
        readSession: () => readSession(raw, c.env.BETTER_AUTH_SECRET),
      })
      return response ?? next()
    })
    .notFound((c) => c.json(API_NOT_FOUND, 404))
}
