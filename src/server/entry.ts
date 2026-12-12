import { handleWithRequestContext } from "#/modules/foundation"
import { withSecurityHeaders } from "./security-headers"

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
  return withSecurityHeaders(response)
}
