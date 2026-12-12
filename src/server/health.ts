import { Hono } from "hono"
import { log } from "#/modules/foundation"

// GET /api/health (DN-5): a status document, not an API error. 200
// {status: "ok"} means the Worker runs and the database answered `select 1`
// as the app role; 503 {status: "down"} means it failed or took too long
// (the log line says which). Never cached.
export const HEALTH_DB_TIMEOUT_MS = 5000

type Outcome = "ok" | "error" | "timeout"

async function ping(run: () => Promise<void>): Promise<Outcome> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<Outcome>((resolve) => {
    timer = setTimeout(() => resolve("timeout"), HEALTH_DB_TIMEOUT_MS)
  })
  // Through a promise, so a ping that throws at once is a 503 too.
  const answer = Promise.resolve()
    .then(run)
    .then(
      (): Outcome => "ok",
      (): Outcome => "error"
    )
  const outcome = await Promise.race([answer, timeout])
  clearTimeout(timer)
  return outcome
}

/** The health route; `pingDatabase` runs `select 1` (src/server.ts). */
export function createHealth(pingDatabase: () => Promise<void>) {
  return new Hono().get("/", async (c) => {
    c.header("cache-control", "no-store")
    const outcome = await ping(pingDatabase)
    if (outcome === "ok") return c.json({ status: "ok" })
    log.warn("foundation.health.degraded", { reason: outcome })
    return c.json({ status: "down" }, 503)
  })
}
