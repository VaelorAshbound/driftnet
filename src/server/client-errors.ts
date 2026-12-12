import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { log, withLogContext } from "#/modules/foundation"
import { ClientErrorReport } from "#/modules/foundation/contract"

/**
 * POST /api/client-errors (DN-20): window.onerror, unhandledrejection and
 * route error boundaries report here. Only the fields below are accepted (no
 * lead data); every string is redacted by the logger. Same-origin JSON only,
 * 16 kB at most, rate limited per client IP by a Cloudflare rate limit
 * binding (void.config.ts).
 */

type Limiter = {
  limit(options: { key: string }): Promise<{ success: boolean }>
}
export type ClientErrorsEnv = { Bindings: { CLIENT_ERRORS_LIMITER: Limiter } }

const MAX_BODY = 16 * 1024
const RETRY_AFTER_SECONDS = 60

const fail = (code: string, message: string, data?: unknown) => ({
  error: data === undefined ? { code, message } : { code, message, data },
})

export const clientErrors = new Hono<ClientErrorsEnv>().post(
  "/",
  async (c, next) => {
    const site = c.req.header("sec-fetch-site")
    if (site !== undefined && site !== "same-origin") {
      return c.json(fail("FORBIDDEN", "Cross-site reports are refused."), 403)
    }
    if (!c.req.header("content-type")?.startsWith("application/json")) {
      return c.json(fail("VALIDATION_FAILED", "Send JSON."), 415)
    }
    return next()
  },
  bodyLimit({
    maxSize: MAX_BODY,
    onError: (c) => c.json(fail("VALIDATION_FAILED", "Report too large."), 413),
  }),
  async (c) => {
    const key = c.req.header("cf-connecting-ip") ?? "unknown"
    const { success } = await c.env.CLIENT_ERRORS_LIMITER.limit({ key })
    if (!success) {
      log.warn("client.error.rate-limited")
      return c.json(
        fail("RATE_LIMITED", "Too many error reports.", {
          retryAfterSeconds: RETRY_AFTER_SECONDS,
        }),
        429,
        { "retry-after": String(RETRY_AFTER_SECONDS) }
      )
    }
    const parsed = ClientErrorReport.safeParse(
      await c.req.json().catch(() => undefined)
    )
    if (!parsed.success) {
      return c.json(fail("VALIDATION_FAILED", "Not an error report."), 422)
    }
    withLogContext({ entryPoint: "client" }, () =>
      log.error("client.error.reported", parsed.data)
    )
    return c.body(null, 204)
  }
)
