import handler, { createServerEntry } from "@tanstack/react-start/server-entry"
import { api } from "./server/api"

/**
 * The Worker's entry (void.config.ts `main`): Hono answers /api/*, TanStack
 * Start everything else. Without `cloudflare.main`, Void uses Start's default
 * entry and this file is ignored (gotchas, "Void + TypeScript").
 */
export default createServerEntry({
  async fetch(request, opts) {
    const { pathname } = new URL(request.url)
    if (pathname === "/api" || pathname.startsWith("/api/")) {
      return api.fetch(request)
    }
    return handler.fetch(request, opts)
  },
})
