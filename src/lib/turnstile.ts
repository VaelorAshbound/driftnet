// Turnstile, Cloudflare's check that a person is signing in (DN-17): what the
// page and the server must agree on.

/** What the widget says its token is for; the server accepts no other. */
export const SIGN_IN_ACTION = "sign-in"

/** The header Better Auth's captcha plugin reads the token from. */
export const TOKEN_HEADER = "x-captcha-response"

/** Cloudflare's published test key, for development and tests: it says yes
 *  to any token (developers.cloudflare.com/turnstile/troubleshooting/testing). */
export const TEST_SECRET_KEY = "1x0000000000000000000000000000000AA"
