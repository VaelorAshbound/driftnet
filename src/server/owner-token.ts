// The owner's tokens for owner-only routes before sign-in exists (DN-17):
// HEALTH_TOKEN for GET /api/health/db, PUSH_SPIKE_TOKEN for the DN-9 push
// spike. Each is a Worker secret, sent in a header (never a URL: traces
// keep URLs). Without a match the route answers the API's own 404.

/** Shorter than this, a configured token opens nothing. */
export const OWNER_TOKEN_MIN_LENGTH = 32

export type Denied = "no-secret" | "weak-secret" | "mismatch"

/**
 * Equal strings, in time that doesn't depend on where they differ. A wrong
 * length returns at once: the length is no secret (OWNER_TOKEN_MIN_LENGTH).
 */
function sameSecret(given: string, secret: string): boolean {
  if (given.length !== secret.length) return false
  let diff = 0
  for (let i = 0; i < secret.length; i++) {
    diff |= given.charCodeAt(i) ^ secret.charCodeAt(i)
  }
  return diff === 0
}

/** Why `given` doesn't open a route guarded by `secret`, or null if it does. */
export function ownerTokenDenied(
  secret: string | undefined,
  given: string | undefined
): Denied | null {
  if (!secret) return "no-secret"
  if (secret.length < OWNER_TOKEN_MIN_LENGTH) return "weak-secret"
  return sameSecret(given ?? "", secret) ? null : "mismatch"
}
