import { Hono } from "hono"

/**
 * Everything under /api (src/server.ts sends it here). Plain Hono routes use
 * the shared error body from SPEC-foundation.md C0:
 * `{ "error": { "code", "message" } }`.
 */
export const api = new Hono().basePath("/api")

api.get("/health", (c) => c.json({ status: "ok" }))

api.notFound((c) =>
  c.json({ error: { code: "NOT_FOUND", message: "No such API route." } }, 404)
)
