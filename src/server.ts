import { env } from "cloudflare:workers"
import handler, { createServerEntry } from "@tanstack/react-start/server-entry"
import { handleWithRequestContext } from "#/modules/foundation"
import { api } from "./server/api"

/**
 * The Worker's entry (void.config.ts `main`): Hono answers /api/*, TanStack
 * Start everything else, all inside the request context (DN-20). Without `cloudflare.main`, Void uses Start's default
 * entry and this file is ignored (gotchas, "Void + TypeScript").
 */
export default createServerEntry({
  fetch(request, opts) {
    // Every request gets a request id, returned as x-request-id and carried
    // on every log line written while it runs (DN-20).
    return handleWithRequestContext(request, (req) => {
      const { pathname } = new URL(req.url)
      if (pathname === "/api" || pathname.startsWith("/api/")) {
        return api.fetch(req, env)
      }
      return handler.fetch(req, opts)
    })
  },
})
