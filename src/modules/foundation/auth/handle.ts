// Better Auth's answer to one request (src/server/auth.ts lets it through),
// with what must happen in the same breath.
import { createAuth, type AuthConfig } from "./auth.ts"
import type { AuthQueries } from "./adapter.ts"
import { secondStep } from "./second-step.ts"

export async function handleAuth(
  config: AuthConfig,
  request: Request
): Promise<Response> {
  const { origin, pathname } = new URL(request.url)
  const ask = (db: AuthQueries) =>
    createAuth({ ...config, db }, origin).handler(request)
  return pathname.startsWith("/api/auth/two-factor/")
    ? secondStep(config.db, request, ask)
    : ask(config.db)
}
