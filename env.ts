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
  // Mail to the owner (DN-19, ADR 0010): a Resend key that may only send, and
  // the sender, "Driftnet <…>", at a domain that Resend knows is ours. Unset,
  // no mail goes out, and the log says so.
  RESEND_API_KEY: string().optional(),
  MAIL_FROM: string().optional(),
  // Another Resend: end-to-end tests have their own. Never set when deployed.
  RESEND_URL: string().optional(),
  // The AI models (DN-24, ADR 0012): an OpenRouter key with a hard credit
  // limit of its own. Unset, nothing that needs a model runs.
  OPENROUTER_API_KEY: string().optional(),
  // Who was deleted and may not come back (docs/runbooks/lead-hash-key.md).
  // Unset, nothing is recorded, added by hand or deleted.
  LEAD_HASH_KEY: string().optional(),
  // POST /api/spike/push (src/server/push-spike.ts, DN-9): the owner's token,
  // sent in the x-push-spike-token header. Unset, the route opens for nobody.
  PUSH_SPIKE_TOKEN: string().optional(),
  // Web Push signing key (ADR 0001): the private `d` of the pair whose public
  // half is VAPID_PUBLIC_KEY in src/lib/vapid.ts.
  VAPID_PRIVATE_KEY: string().optional(),
})
