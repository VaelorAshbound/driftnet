import { Hono, type Context } from "hono"
import { log } from "#/modules/foundation"
import { API_NOT_FOUND } from "./not-found"
import { rateKey, rateLimited, type Limiter } from "./rate-limit"

// Two health checks (DN-5, split in the DN-6 audit), both never cached and
// rate limited per client IP (void.config.ts HEALTH_LIMITER):
//
// GET /api/health, public: 200 {status: "ok"} means the Worker runs. It
//   never touches the database, so a stranger can't keep Neon awake (its
//   compute is billed while awake) or learn whether it is up.
// GET /api/health/db, the owner's (pnpm live-check, a rare manual run):
//   the same, plus `select 1` as the app role through Hyperdrive; 503
//   {status: "down"} when it fails or takes too long (the log line says
//   which). It needs the HEALTH_TOKEN secret in the x-health-token header,
//   never in a URL (traces keep URLs). Without it, the API's own 404:
//   nothing shows the route exists. Uptime monitors use /api/health: one
//   that polled this would keep Neon awake around the clock.
export const HEALTH_DB_TIMEOUT_MS = 5000

/** Shorter than this, a configured token opens nothing. */
export const HEALTH_TOKEN_MIN_LENGTH = 32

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

export type HealthEnv = {
  // HEALTH_TOKEN: a Worker secret (env.ts, `void secret put HEALTH_TOKEN`);
  // locally from .env.
  Bindings: { HEALTH_LIMITER: Limiter; HEALTH_TOKEN?: string }
}

/**
 * Equal strings, in time that doesn't depend on where they differ. A wrong
 * length returns at once: the length is no secret (HEALTH_TOKEN_MIN_LENGTH).
 */
function sameSecret(given: string, secret: string): boolean {
  if (given.length !== secret.length) return false
  let diff = 0
  for (let i = 0; i < secret.length; i++) {
    diff |= given.charCodeAt(i) ^ secret.charCodeAt(i)
  }
  return diff === 0
}

async function overLimit(c: Context<HealthEnv>): Promise<boolean> {
  const key = rateKey(c.req.header("cf-connecting-ip"))
  const { success } = await c.env.HEALTH_LIMITER.limit({ key })
  if (!success) log.warn("foundation.health.rate-limited")
  return !success
}

type Denied = "no-secret" | "weak-secret" | "mismatch"

/** Why this request may not run the database check, or null if it may. */
function denied(c: Context<HealthEnv>): Denied | null {
  const token = c.env.HEALTH_TOKEN
  if (!token) return "no-secret"
  if (token.length < HEALTH_TOKEN_MIN_LENGTH) return "weak-secret"
  return sameSecret(c.req.header("x-health-token") ?? "", token)
    ? null
    : "mismatch"
}

/** The health routes; `pingDatabase` runs `select 1` (src/server.ts). */
export function createHealth(pingDatabase: () => Promise<void>) {
  return new Hono<HealthEnv>()
    .use(async (c, next) => {
      c.header("cache-control", "no-store")
      if (await overLimit(c)) return rateLimited("Too many health checks.")
      return next()
    })
    .get("/", (c) => c.json({ status: "ok" }))
    .get("/db", async (c) => {
      const reason = denied(c)
      if (reason) {
        // The reason is for the owner's logs; every caller sees the 404.
        log.warn("foundation.health.denied", { reason })
        return c.json(API_NOT_FOUND, 404)
      }
      const outcome = await ping(pingDatabase)
      if (outcome === "ok") return c.json({ status: "ok" })
      log.warn("foundation.health.degraded", { reason: outcome })
      return c.json({ status: "down" }, 503)
    })
}
