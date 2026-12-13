import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { redactMessage, redactStack } from "#/lib/redact"
import { log, withLogContext } from "#/modules/foundation"
import { ClientErrorReport } from "#/modules/foundation/contract"
import { rateKey, rateLimited, type Limiter } from "./rate-limit"

/**
 * POST /api/client-errors (DN-20): window.onerror, unhandledrejection and
 * route error boundaries report here. Only the fields below are accepted (no
 * lead data). Free text from the browser can still carry lead data, so the
 * message is kept up to its first quote and the stack to its frames, then
 * the logger redacts every string. Logged at warn: anyone can post here, so
 * a stranger must not be able to raise error alerts. Same-origin JSON only,
 * 16 kB at most, rate limited per client IP (per /64 for IPv6, which one
 * host gets whole) by a Cloudflare rate limit binding (void.config.ts).
 */

export type ClientErrorsEnv = { Bindings: { CLIENT_ERRORS_LIMITER: Limiter } }

const MAX_BODY = 16 * 1024

const fail = (code: string, message: string) => ({ error: { code, message } })

/** `application/json` itself, any case, with or without parameters. */
const isJson = (type: string | undefined) =>
  type?.split(";")[0]?.trim().toLowerCase() === "application/json"

export const clientErrors = new Hono<ClientErrorsEnv>().post(
  "/",
  async (c, next) => {
    const site = c.req.header("sec-fetch-site")
    if (site !== undefined && site !== "same-origin") {
      return c.json(fail("FORBIDDEN", "Cross-site reports are refused."), 403)
    }
    if (!isJson(c.req.header("content-type"))) {
      return c.json(fail("VALIDATION_FAILED", "Send JSON."), 415)
    }
    return next()
  },
  bodyLimit({
    maxSize: MAX_BODY,
    onError: (c) => c.json(fail("VALIDATION_FAILED", "Report too large."), 413),
  }),
  async (c) => {
    const key = rateKey(c.req.header("cf-connecting-ip"))
    const { success } = await c.env.CLIENT_ERRORS_LIMITER.limit({ key })
    if (!success) {
      log.warn("client.error.rate-limited")
      return rateLimited("Too many error reports.")
    }
    const parsed = ClientErrorReport.safeParse(
      await c.req.json().catch(() => undefined)
    )
    if (!parsed.success) {
      return c.json(fail("VALIDATION_FAILED", "Not an error report."), 422)
    }
    const { message, stack, ...rest } = parsed.data
    withLogContext({ entryPoint: "client" }, () =>
      log.warn("client.error.reported", {
        ...rest,
        message: redactMessage(message),
        stack: stack === undefined ? undefined : redactStack(stack),
      })
    )
    return c.body(null, 204)
  }
)
