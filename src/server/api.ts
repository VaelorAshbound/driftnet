import { Hono, type ErrorHandler } from "hono"
import { HTTPException } from "hono/http-exception"
import { clientErrors, type ClientErrorsEnv } from "./client-errors"

/**
 * Everything under /api (src/server.ts sends it here). Plain Hono routes use
 * the shared error body from SPEC-foundation.md C0:
 * `{ "error": { "code", "message" } }`.
 */
export const api = new Hono<ClientErrorsEnv>().basePath("/api")

/**
 * Bugs go back up to the Worker entry (handleWithRequestContext), which logs
 * them redacted with the request id and answers the shared INTERNAL body.
 * Hono's own default would answer plain text and log nothing.
 */
export const apiErrorHandler: ErrorHandler = (error) => {
  if (error instanceof HTTPException) return error.getResponse()
  throw error
}

api.onError(apiErrorHandler)

api.get("/health", (c) => c.json({ status: "ok" }))
api.route("/client-errors", clientErrors)

api.notFound((c) =>
  c.json({ error: { code: "NOT_FOUND", message: "No such API route." } }, 404)
)
