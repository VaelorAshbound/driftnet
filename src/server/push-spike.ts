import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { z } from "zod"
import { VAPID_PUBLIC_KEY, VAPID_SUBJECT } from "#/lib/vapid"
import { PushSubscriptionInput } from "#/lib/push-subscription"
import { log, sendPush } from "#/modules/foundation"
import { API_NOT_FOUND } from "./not-found"
import { apiError, isJson } from "./json-api"
import { ownerTokenDenied } from "./owner-token"
import { rateKey, rateLimited, type Limiter } from "./rate-limit"

// POST /api/spike/push (DN-9 spike, ADR 0001): the live Worker sends one
// fixed test message to the subscription in the body. The owner's laptop
// calls it (pnpm push:spike) with the PUSH_SPIKE_TOKEN secret in the
// x-push-spike-token header; without it, the API's 404. A per-IP rate
// limit (429) runs first, as on /api/health, so a stranger can't fill the
// logs; past it, a stranger can tell the route exists, which a public repo
// shows anyway. Nothing is stored. F20 (DN-23) replaces it with signed-in
// subscribe and notify().

export type PushSpikeEnv = {
  Bindings: {
    PUSH_SPIKE_LIMITER: Limiter
    PUSH_SPIKE_TOKEN?: string
    VAPID_PRIVATE_KEY?: string
  }
}

/** What the phone shows; the tap opens the spike page (DN-9 PR 2). */
export const SPIKE_PAYLOAD = {
  title: "Driftnet",
  body: "Push works: this came from the Worker.",
  url: "/spike/push?from=push",
} as const

const MAX_BODY = 4 * 1024

const Body = z.object({ subscription: PushSubscriptionInput })

/** The route; tests pass the public half of their own key pair. */
export const createPushSpike = (publicKey = VAPID_PUBLIC_KEY) =>
  new Hono<PushSpikeEnv>().post(
    "/",
    async (c, next) => {
      c.header("cache-control", "no-store")
      // Before the token check, so a stranger can't fill the logs with
      // denied lines either.
      const key = rateKey(c.req.header("cf-connecting-ip"))
      const { success } = await c.env.PUSH_SPIKE_LIMITER.limit({ key })
      if (!success) {
        log.warn("foundation.push-spike.rate-limited")
        return rateLimited("Too many push tests.")
      }
      const reason = ownerTokenDenied(
        c.env.PUSH_SPIKE_TOKEN,
        c.req.header("x-push-spike-token")
      )
      if (reason) {
        log.warn("foundation.push-spike.denied", { reason })
        return c.json(API_NOT_FOUND, 404)
      }
      if (!isJson(c.req.header("content-type"))) {
        return c.json(apiError("VALIDATION_FAILED", "Send JSON."), 415)
      }
      return next()
    },
    bodyLimit({
      maxSize: MAX_BODY,
      onError: (c) =>
        c.json(apiError("VALIDATION_FAILED", "Body too large."), 413),
    }),
    async (c) => {
      const parsed = await Body.safeParseAsync(
        await c.req.json().catch(() => undefined)
      )
      if (!parsed.success) {
        return c.json(
          apiError("VALIDATION_FAILED", "Not a push subscription."),
          422
        )
      }
      const privateKey = c.env.VAPID_PRIVATE_KEY
      if (!privateKey) throw new Error("VAPID_PRIVATE_KEY is not set")
      const outcome = await sendPush(
        parsed.data.subscription,
        SPIKE_PAYLOAD,
        { subject: VAPID_SUBJECT, publicKey, privateKey },
        // Ten minutes: a test that arrives later than that is a failed test.
        { ttl: 600, urgency: "high", topic: "spike" }
      )
      if (outcome.status === "rejected") {
        return c.json(
          apiError(
            "UPSTREAM_FAILED",
            `The push service answered ${outcome.pushStatus}.`
          ),
          502
        )
      }
      return c.json(outcome)
    }
  )
