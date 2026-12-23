// The typed API's server side (SPEC-foundation C0, DN-15): runs a router's
// procedures, answers with the shared error codes only, and logs every call.
import type { AnyContractRouter } from "@orpc/contract"
import { ORPCError, ValidationError, type Router } from "@orpc/server"
import { BodyLimitPlugin, RPCHandler } from "@orpc/server/fetch"
import { fromOtherSite } from "#/lib/other-site.ts"
import { API_ERRORS, type ApiErrorCode } from "../contract.ts"
import { log } from "../log.ts"

const RPC_PREFIX = "/api/rpc"

/** Text only: files go straight to storage. */
export const MAX_BODY = 256 * 1024

/** Enough for any form, and wrong input can't make a huge answer. */
const MAX_ISSUES = 20
const MAX_TEXT = 200

/** A field's own name. A record's key can be anything, a person's name too. */
const FIELD = /^\w{1,40}$/

/** Procedures that need nothing from the caller but their input. */
export type RpcRouter = Router<AnyContractRouter, Record<never, never>>

/** oRPC's own codes, in ours. */
const LIBRARY_CODES = new Map<string, ApiErrorCode>([
  ["BAD_REQUEST", "VALIDATION_FAILED"],
  ["PAYLOAD_TOO_LARGE", "VALIDATION_FAILED"],
])

const isShared = (code: string): code is ApiErrorCode =>
  Object.hasOwn(API_ERRORS, code)

const shorten = <T>(value: T) =>
  typeof value === "string" ? value.slice(0, MAX_TEXT) : value

/** What was wrong with an input or an answer; nothing for any other error. */
function issuesOf(from: unknown) {
  const { data } = API_ERRORS.VALIDATION_FAILED.data.safeParse(from)
  return (data?.issues ?? []).slice(0, MAX_ISSUES).map((issue) => ({
    path: issue.path.map(shorten),
    message: shorten(issue.message),
  }))
}

const fieldName = (path: readonly (string | number)[]) =>
  path.map((part) => (FIELD.test(String(part)) ? part : "*")).join(".")

/** An error with the table's status, and only the data the table declares. */
function sharedError(
  code: ApiErrorCode,
  given: { message?: string; data?: unknown; cause?: unknown } = {}
) {
  const row = API_ERRORS[code]
  const declared = "data" in row ? row.data.safeParse(given.data) : undefined
  return new ORPCError(code, {
    message: given.message ?? row.message,
    cause: given.cause,
    status: row.status,
    data: declared?.data,
    defined: declared?.success ?? true,
  })
}

/** What the client may know about any error: a shared one as it is, oRPC's
 *  own in our words, and nothing at all about the rest. */
function toShared(error: unknown) {
  if (!(error instanceof ORPCError))
    return sharedError("INTERNAL", { cause: error })
  const { code, message, data, cause } = error
  if (isShared(code) && code !== "INTERNAL")
    return sharedError(code, { message, data, cause })
  const translated = LIBRARY_CODES.get(code)
  if (translated)
    return sharedError(translated, { data: { issues: issuesOf(data) }, cause })
  return sharedError("INTERNAL", { cause: cause ?? error })
}

function logFailure(
  { code, status, data, cause }: ReturnType<typeof toShared>,
  call: { procedure: string; durationMs: number }
) {
  const issues = issuesOf(cause instanceof ValidationError ? cause : data)
  const serverFault = status >= 500
  log[serverFault ? "error" : "warn"]("foundation.rpc.failed", {
    ...call,
    code,
    fields: issues.map((issue) => fieldName(issue.path)),
    error: serverFault ? cause : undefined,
  })
}

/** `/api/rpc/leads/list` → `leads.list` */
const procedureOf = (pathname: string) =>
  pathname.slice(RPC_PREFIX.length).split("/").filter(Boolean).join(".")

/**
 * Answers a call to one of the router's procedures, or undefined when it has
 * no such procedure. Only our own pages may call: a request sent by another
 * site would carry the owner's session.
 */
export function createRpcHandler(router: RpcRouter) {
  const handler = new RPCHandler(router, {
    plugins: [new BodyLimitPlugin({ maxBodySize: MAX_BODY })],
    interceptors: [
      async (options) => {
        const procedure = procedureOf(options.request.url.pathname)
        const started = performance.now()
        const elapsedMs = () => Math.round(performance.now() - started)
        try {
          const result = await options.next()
          if (result.matched)
            log.info("foundation.rpc.completed", {
              procedure,
              durationMs: elapsedMs(),
            })
          return result
        } catch (error) {
          const answer = toShared(error)
          logFailure(answer, { procedure, durationMs: elapsedMs() })
          throw answer
        }
      },
      (options) => {
        if (fromOtherSite(options.request.url, options.request.headers))
          throw sharedError("FORBIDDEN")
        return options.next()
      },
    ],
  })
  return async (request: Request): Promise<Response | undefined> => {
    const { response } = await handler.handle(request, { prefix: RPC_PREFIX })
    return response
  }
}
