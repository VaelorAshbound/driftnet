import { NO_CONTENT_CSP } from "#/lib/csp"
import { handleWithRequestContext } from "#/modules/foundation"
import { setSecurityHeaders } from "./security-headers"

type Route = (request: Request) => Response | Promise<Response>

/**
 * Every request the Worker answers (src/server.ts): Hono gets /api/*,
 * TanStack Start everything else, inside the request context (DN-20), and
 * every answer, a crash's 500 included, leaves with the security headers.
 */
export async function handleRequest(
  request: Request,
  routes: { api: Route; start: Route }
): Promise<Response> {
  const response = await handleWithRequestContext(request, (req) => {
    const { pathname } = new URL(req.url)
    const isApi = pathname === "/api" || pathname.startsWith("/api/")
    return isApi ? routes.api(req) : routes.start(req)
  })
  // handleWithRequestContext always answers with its own copy (it adds
  // x-request-id), so these headers are mutable even when the route's
  // weren't (a redirect, a fetch() answer): no second copy of the body.
  setSecurityHeaders(response.headers)
  // Pages carry their own policy with this request's nonce (src/routes/
  // __root.tsx); anything else may load and run nothing.
  if (!response.headers.has("content-security-policy")) {
    response.headers.set("content-security-policy", NO_CONTENT_CSP)
  }
  // Nothing the Worker answers is meant for a shared cache: pages are
  // per-request (their nonce), the API is private. A route that knows
  // better sets its own.
  if (!response.headers.has("cache-control")) {
    response.headers.set("cache-control", "no-store")
  }
  return response
}
