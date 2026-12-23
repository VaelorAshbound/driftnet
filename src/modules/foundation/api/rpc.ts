// The typed API's server side (SPEC-foundation C0, DN-15): runs a router's
// procedures, answers with the shared error codes only, and logs every call.
import { ORPCError, ValidationError, type AnyRouter } from "@orpc/server"
import { BodyLimitPlugin, RPCHandler } from "@orpc/server/fetch"
import { fromOtherSite } from "#/lib/other-site.ts"
import { API_ERRORS, type ApiErrorCode } from "../contract.ts"
import { log } from "../log.ts"

export const RPC_PREFIX = "/api/rpc"

/** Text only: files go straight to storage. */
export const MAX_BODY = 256 * 1024

/** Enough for any form, and wrong input can't make a huge answer. */
const MAX_ISSUES = 20

/** oRPC's own codes, in ours. A GET is no procedure, whatever its path. */
const OWN_CODES = new Map<string, ApiErrorCode>([
  ["BAD_REQUEST", "VALIDATION_FAILED"],
  ["PAYLOAD_TOO_LARGE", "VALIDATION_FAILED"],
  ["METHOD_NOT_SUPPORTED", "NOT_FOUND"],
])

const isShared = (code: string): code is ApiErrorCode =>
  Object.hasOwn(API_ERRORS, code)

type Issue = { path?: readonly unknown[] | undefined }
const issuesOf = (from: unknown): Issue[] => {
  const { issues } = (from ?? {}) as { issues?: unknown }
  return Array.isArray(issues) ? issues.slice(0, MAX_ISSUES) : []
}

/** An error with the table's status, and only the data the table declares. */
function shared(
  code: ApiErrorCode,
  { data, ...options }: { message?: string; data?: unknown; cause?: unknown }
) {
  const error = API_ERRORS[code]
  const declared = "data" in error ? error.data.safeParse(data) : undefined
  return new ORPCError(code, {
    message: error.message,
    ...options,
    status: error.status,
    data: declared?.data,
    defined: declared?.success ?? true,
  })
}

/** What the client may know about any error: a shared one as it is, oRPC's
 *  own in our words, and nothing at all about the rest. */
function toShared(error: unknown) {
  if (!(error instanceof ORPCError)) return shared("INTERNAL", { cause: error })
  const { code, message, data, cause } = error
  if (isShared(code) && code !== "INTERNAL")
    return shared(code, { message, data, cause })
  const ours = OWN_CODES.get(code)
  if (ours) return shared(ours, { data: { issues: issuesOf(data) }, cause })
  return shared("INTERNAL", { cause: cause ?? error })
}

function logFailure(error: ReturnType<typeof toShared>, call: object) {
  const { code, data, cause } = error
  const issues = issuesOf(cause instanceof ValidationError ? cause : data)
  const ours = error.status >= 500
  log[ours ? "error" : "warn"]("foundation.rpc.failed", {
    ...call,
    code,
    fields: issues.map((issue) => (issue.path ?? []).join(".")),
    error: ours ? cause : undefined,
  })
}

/**
 * Answers a call to one of the router's procedures, or undefined when it has
 * no such procedure. Only our own pages may call: a request sent by another
 * site would carry the owner's session.
 */
export function createRpcHandler(router: AnyRouter) {
  const handler = new RPCHandler(router, {
    plugins: [new BodyLimitPlugin({ maxBodySize: MAX_BODY })],
    interceptors: [
      async (options) => {
        const started = performance.now()
        const call = () => ({
          procedure: options.request.url.pathname
            .slice(RPC_PREFIX.length + 1)
            .replaceAll("/", "."),
          durationMs: Math.round(performance.now() - started),
        })
        try {
          const result = await options.next()
          if (result.matched) log.info("foundation.rpc.completed", call())
          return result
        } catch (error) {
          const answer = toShared(error)
          logFailure(answer, call())
          throw answer
        }
      },
      (options) => {
        if (fromOtherSite(options.request.headers["sec-fetch-site"]))
          throw new ORPCError("FORBIDDEN")
        return options.next()
      },
    ],
  })
  return async (request: Request): Promise<Response | undefined> => {
    const { response } = await handler.handle(request, { prefix: RPC_PREFIX })
    return response
  }
}
