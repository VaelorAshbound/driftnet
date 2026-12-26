import { NO_CONTENT_CSP } from "#/lib/csp"
import { HOLDS_DATA } from "#/lib/kept"
import { isOpenToAll, signInFor } from "#/lib/sign-in-page"
import { handleWithRequestContext } from "#/modules/foundation"
import { setSecurityHeaders } from "./security-headers"

type Route = (request: Request) => Response | Promise<Response>

/** What an emergency deploy's pages clear (ADR 0002, incident rule). */
export const EMERGENCY_CLEAR = '"cache", "storage"'

/** Something a page or the service worker asks for by itself. Only browsers
 *  say what a request is for. */
const isForAPage = (headers: Headers) =>
  headers.has("sec-fetch-dest") && headers.get("sec-fetch-mode") !== "navigate"

/**
 * Every request the Worker answers (src/server.ts): Hono gets /api/*,
 * TanStack Start everything else, inside the request context (DN-20), and
 * every answer, a crash's 500 included, leaves with the security headers.
 * Only `signedIn` requests reach a page, but for the few in isOpenToAll; any
 * other is sent to the sign-in page, a new route's too (DN-17, ADR 0008).
 * That is for someone who opens a page: a script or a file that isn't there
 * gets a plain no, or the service worker would keep the sign-in page in its
 * place.
 * `emergency` (a DRIFTNET_SW_KILL=1 build): pages also clear the browser's
 * caches and storage, workers included.
 */
export async function handleRequest(
  request: Request,
  routes: {
    api: Route
    start: Route
    signedIn: (request: Request) => boolean | Promise<boolean>
  },
  options: { emergency?: boolean } = {}
): Promise<Response> {
  const { pathname, search } = new URL(request.url)
  const isApi = pathname === "/api" || pathname.startsWith("/api/")
  const response = await handleWithRequestContext(request, async (req) => {
    if (isApi) return routes.api(req)
    if (isOpenToAll(pathname) || (await routes.signedIn(req)))
      return routes.start(req)
    if (isForAPage(req.headers)) return new Response(null, { status: 401 })
    const page = req.method === "GET" ? `${pathname}${search}` : undefined
    return new Response(null, {
      status: 303,
      headers: { location: signInFor(page) },
    })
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
  // Whatever its route says (ADR 0017).
  if (response.headers.has(HOLDS_DATA)) {
    response.headers.set("cache-control", "private, no-store")
  }
  if (options.emergency && !isApi) {
    response.headers.set("clear-site-data", EMERGENCY_CLEAR)
  }
  return response
}
