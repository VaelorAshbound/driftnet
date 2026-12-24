// Turnstile, Cloudflare's check that a person is signing in (DN-17): what the
// page and the server must agree on.

/** What the widget says its token is for; the server accepts no other. */
export const SIGN_IN_ACTION = "sign-in"

/** Where the app lives, the only site our own key works on. */
export const LIVE_HOST = "app.runtimedrift.dev"

/** Our widget's site key. Public: every visitor's browser gets it. */
const LIVE_SITE_KEY = "0x4AAAAAAG_tY-cA4tMee8HK"

/** Cloudflare's published test key: its widget says yes by itself. */
export const TEST_SITE_KEY = "1x00000000000000000000AA"

export const siteKeyFor = (host: string) =>
  host === LIVE_HOST ? LIVE_SITE_KEY : TEST_SITE_KEY

/** The header Better Auth's captcha plugin reads the token from. */
export const TOKEN_HEADER = "x-captcha-response"

/** Cloudflare's published test key, for development and tests: it says yes
 *  to any token (developers.cloudflare.com/turnstile/troubleshooting/testing). */
export const TEST_SECRET_KEY = "1x0000000000000000000000000000000AA"
