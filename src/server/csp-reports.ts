import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { z } from "zod"
import { fromOtherSite } from "#/lib/other-site"
import { log, withLogContext } from "#/modules/foundation"
import { apiError } from "./json-api"
import { rateKey, rateLimited, type Limiter } from "./rate-limit"

/**
 * POST /api/csp-reports (DN-31): what the browser refused on one of our pages
 * (`report-to`, src/lib/csp.ts), so a policy that breaks a page is seen. Sent
 * by the browser itself, so anyone can post here: nothing is echoed, logged
 * at warn like client errors, 20 lines at most, and rate limited per client
 * IP. Of a URL only the path is kept, of a script never the text (`sample`).
 */

export type CspReportsEnv = { Bindings: { CSP_REPORTS_LIMITER: Limiter } }

// Each report repeats the whole policy, and a browser that is refused tries
// again and then drops them: a page that breaks badly must fit.
const MAX_BODY = 128 * 1024
const MAX_REPORTS = 100
const MAX_LINES = 20

const Text = z.string().max(4000)
/** "script-src-elem", "inline", "blob", "trusted-types-sink". */
const WORD = /^[a-z-]{1,40}$/
const Place = z.int().nonnegative().nullish()
/** CSPViolationReport as the Reporting API sends it (MDN). */
const CspReports = z
  .array(
    z.object({
      type: Text,
      body: z
        .object({
          documentURL: Text,
          effectiveDirective: z.string().regex(WORD),
          disposition: z.enum(["enforce", "report"]),
          blockedURL: Text.nullish(),
          sourceFile: Text.nullish(),
          lineNumber: Place,
          columnNumber: Place,
        })
        .nullable()
        .catch(null),
    })
  )
  .max(MAX_REPORTS)

/** `/leads` of our own, `https://host/path` of another's, or a word. Any other
 *  text isn't a browser's. */
function placeOf(url: string | null | undefined, own: string) {
  if (!url) return undefined
  if (!URL.canParse(url)) return WORD.test(url) ? url : undefined
  const { origin, protocol, pathname } = new URL(url)
  if (origin === own) return pathname
  // No origin (data:): what follows can be anything.
  return origin === "null" ? protocol : `${origin}${pathname}`
}

/** What an extension of the browser does in our page isn't ours. Browsers cut
 *  its address down to "chrome-extension". */
const isExtensions = (url: string | null | undefined) =>
  /^[a-z-]*extension(:|$)/.test(url ?? "")

export const cspReports = new Hono<CspReportsEnv>().post(
  "/",
  async (c, next) => {
    if (fromOtherSite(c.req.url, c.req.header()))
      return c.json(
        apiError("FORBIDDEN", "Cross-site reports are refused."),
        403
      )
    const type = c.req.header("content-type")?.split(";")[0]?.trim()
    if (type?.toLowerCase() !== "application/reports+json")
      return c.json(apiError("VALIDATION_FAILED", "Send reports."), 415)
    return next()
  },
  bodyLimit({
    maxSize: MAX_BODY,
    onError: (c) =>
      c.json(apiError("VALIDATION_FAILED", "Reports too large."), 413),
  }),
  async (c) => {
    const key = rateKey(c.req.header("cf-connecting-ip"))
    const { success } = await c.env.CSP_REPORTS_LIMITER.limit({ key })
    if (!success) {
      log.warn("csp.report.rate-limited")
      return rateLimited("Too many reports.")
    }
    const parsed = CspReports.safeParse(
      await c.req.json().catch(() => undefined)
    )
    if (!parsed.success)
      return c.json(
        apiError("VALIDATION_FAILED", "Not a list of reports."),
        422
      )
    const own = new URL(c.req.url).origin
    // The same thing refused again and again is one line, with a count.
    const seen = new Map<string, { count: number; fields: object }>()
    for (const { type, body } of parsed.data) {
      if (type !== "csp-violation" || !body) continue
      if (isExtensions(body.blockedURL) || isExtensions(body.sourceFile))
        continue
      const fields = {
        directive: body.effectiveDirective,
        disposition: body.disposition,
        route: placeOf(body.documentURL, own),
        blocked: placeOf(body.blockedURL, own),
        source: placeOf(body.sourceFile, own),
        line: body.lineNumber ?? undefined,
        column: body.columnNumber ?? undefined,
      }
      const key = JSON.stringify(fields)
      seen.set(key, { fields, count: (seen.get(key)?.count ?? 0) + 1 })
    }
    withLogContext({ entryPoint: "client" }, () => {
      for (const { fields, count } of [...seen.values()].slice(0, MAX_LINES))
        log.warn("csp.violation.reported", { ...fields, count })
    })
    return c.body(null, 204)
  }
)
