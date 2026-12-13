import { defineEnv, string } from "void/env"

// Server values the app reads (Void: docs/guide/env-vars.md). Locally from
// .env; deployed, Worker secrets set with `void secret put`, never .env.
export default defineEnv({
  // GET /api/health/db (src/server/health.ts): the owner's token, sent in
  // the x-health-token header. Optional: unset, the route opens for nobody.
  HEALTH_TOKEN: string().optional(),
})
