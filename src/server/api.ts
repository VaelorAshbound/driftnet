import { Hono, type ErrorHandler } from "hono"
import { HTTPException } from "hono/http-exception"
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

/** Every binding a route under /api reads (void.config.ts). */
export type ApiEnv = {
  Bindings: ClientErrorsEnv["Bindings"] &
    HealthEnv["Bindings"] &
    PushSpikeEnv["Bindings"]
}

export type ApiDeps = {
  /** Runs `select 1` as the app role (src/server.ts; tests pass a fake). */
  pingDatabase: () => Promise<void>
}

/**
 * Everything under /api (src/server.ts sends it here). Plain Hono routes use
 * the shared error body from SPEC-foundation.md C0:
 * `{ "error": { "code", "message" } }`.
 */
export function createApi(deps: ApiDeps) {
  return new Hono<ApiEnv>()
    .basePath("/api")
    .onError(apiErrorHandler)
    .route("/health", createHealth(deps.pingDatabase))
    .route("/client-errors", clientErrors)
    .route("/spike/push", createPushSpike())
    .notFound((c) => c.json(API_NOT_FOUND, 404))
}
