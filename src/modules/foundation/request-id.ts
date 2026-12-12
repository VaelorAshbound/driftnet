// Request context at the Worker entry (DN-20): every request gets a UUIDv7
// request id, returned as `x-request-id` and attached (with Cloudflare's
// cf-ray) to every log line written while it runs: Hono, oRPC and Start
// server functions all run inside it. A client-sent id is ignored, so logs
// can't be forged into someone else's trail.
import { uuidv7 } from "#/lib/uuidv7.ts"
import { log, withLogContext, type EntryPoint } from "./log.ts"

const SERVER_FN_PREFIX = "/_serverFn/"

function withHeader(response: Response, requestId: string): Response {
  // Responses from fetch() or Response.redirect() have immutable headers.
  const out = new Response(response.body, response)
  out.headers.set("x-request-id", requestId)
  return out
}

export async function handleWithRequestContext(
  request: Request,
  next: (request: Request) => Response | Promise<Response>
): Promise<Response> {
  const requestId = uuidv7()
  const { pathname } = new URL(request.url)
  const entryPoint: EntryPoint = pathname.startsWith(SERVER_FN_PREFIX)
    ? "server-fn"
    : "http"
  const cfRay = request.headers.get("cf-ray") ?? undefined
  const started = performance.now()

  return withLogContext({ requestId, cfRay, entryPoint }, async () => {
    const base = { method: request.method, path: pathname }
    try {
      const response = await next(request)
      const fields = {
        ...base,
        status: response.status,
        durationMs: Math.round(performance.now() - started),
      }
      if (response.status >= 500)
        log.error("foundation.request.completed", fields)
      else log.info("foundation.request.completed", fields)
      return withHeader(response, requestId)
    } catch (error) {
      log.error("foundation.request.failed", {
        ...base,
        error,
        durationMs: Math.round(performance.now() - started),
      })
      const body = {
        error: { code: "INTERNAL", message: "Something went wrong." },
      }
      return withHeader(Response.json(body, { status: 500 }), requestId)
    }
  })
}
