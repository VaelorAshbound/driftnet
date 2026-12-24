import { defineEnv, string } from "void/env"

// Server values the app reads (Void: docs/guide/env-vars.md). Locally from
// .env; deployed, Worker secrets set with `void secret put`, never .env.
export default defineEnv({
  // GET /api/health/db (src/server/health.ts): the owner's token, sent in
  // the x-health-token header. Optional: unset, the route opens for nobody.
  HEALTH_TOKEN: string().optional(),
  // Better Auth (DN-17): signs the session cookie and encrypts the
  // authenticator's key. Set by pnpm owner:create, which must use the same
  // one. Unset, nobody can sign in.
  BETTER_AUTH_SECRET: string().optional(),
  // Turnstile (DN-17): asks Cloudflare whether a sign-in's token is good.
  // Locally the published test key (src/lib/turnstile.ts). Unset, nobody can
  // sign in with a password.
  TURNSTILE_SECRET_KEY: string().optional(),
  // POST /api/spike/push (src/server/push-spike.ts, DN-9): the owner's token,
  // sent in the x-push-spike-token header. Unset, the route opens for nobody.
  PUSH_SPIKE_TOKEN: string().optional(),
  // Web Push signing key (ADR 0001): the private `d` of the pair whose public
  // half is VAPID_PUBLIC_KEY in src/lib/vapid.ts.
  VAPID_PRIVATE_KEY: string().optional(),
})
