import { Hono } from "hono"
import { log } from "#/modules/foundation"
import { rateKey, rateLimited, type Limiter } from "./rate-limit"

// GET /api/health (DN-5): a status document, not an API error. 200
// {status: "ok"} means the Worker runs and the database answered `select 1`
// as the app role; 503 {status: "down"} means it failed or took too long
// (the log line says which). Never cached. Rate limited per client IP
// (void.config.ts HEALTH_LIMITER) before the ping, so a stranger can't keep
// the database awake or run up its compute (DN-6).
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

export type HealthEnv = { Bindings: { HEALTH_LIMITER: Limiter } }

/** The health route; `pingDatabase` runs `select 1` (src/server.ts). */
export function createHealth(pingDatabase: () => Promise<void>) {
  return new Hono<HealthEnv>().get("/", async (c) => {
    c.header("cache-control", "no-store")
    const key = rateKey(c.req.header("cf-connecting-ip"))
    const { success } = await c.env.HEALTH_LIMITER.limit({ key })
    if (!success) {
      log.warn("foundation.health.rate-limited")
      return rateLimited("Too many health checks.")
    }
    const outcome = await ping(pingDatabase)
    if (outcome === "ok") return c.json({ status: "ok" })
    log.warn("foundation.health.degraded", { reason: outcome })
    return c.json({ status: "down" }, 503)
  })
}
