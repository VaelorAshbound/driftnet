import type { AnyRouter } from "@orpc/server"
import { Hono, type ErrorHandler } from "hono"
import { HTTPException } from "hono/http-exception"
import { createRpcHandler } from "#/modules/foundation"
import { clientErrors, type ClientErrorsEnv } from "./client-errors"
import { createHealth, type HealthEnv } from "./health"
import { API_NOT_FOUND } from "./not-found"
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

/** Every module's procedures, under its module id: none yet. */
const appRouter: AnyRouter = {}

/** Every binding a route under /api reads (void.config.ts). */
export type ApiEnv = {
  Bindings: ClientErrorsEnv["Bindings"] &
    HealthEnv["Bindings"] &
    PushSpikeEnv["Bindings"]
}

export type ApiDeps = {
  /** Runs `select 1` as the app role (src/server.ts; tests pass a fake). */
  pingDatabase: () => Promise<void>
  /** Tests pass procedures of their own. */
  router?: AnyRouter
}

/**
 * Everything under /api (src/server.ts sends it here): the typed API at
 * /api/rpc, and plain Hono routes with the shared error body from
 * SPEC-foundation.md C0: `{ "error": { "code", "message" } }`.
 */
export function createApi({ pingDatabase, router = appRouter }: ApiDeps) {
  const answerRpc = createRpcHandler(router)
  return new Hono<ApiEnv>()
    .basePath("/api")
    .onError(apiErrorHandler)
    .route("/health", createHealth(pingDatabase))
    .route("/client-errors", clientErrors)
    .route("/spike/push", createPushSpike())
    .all("/rpc/*", async (c, next) => (await answerRpc(c.req.raw)) ?? next())
    .notFound((c) => c.json(API_NOT_FOUND, 404))
}
