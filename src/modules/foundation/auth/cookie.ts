// The quick look at who is asking, for pages (DN-17, ADR 0008). For data,
// session.ts asks the database.
import { parseSigned } from "hono/utils/cookie"
import { CHALLENGE_COOKIE } from "./passkey.ts"

/** Over https the names start with "__Host-": the browser takes such a cookie
 *  only from this very host. One with Better Auth's own "__Secure-" can come
 *  from any site under our domain, which could keep the owner signed out. */
export function cookiesOf(address: string) {
  const secure = address.startsWith("https:")
  return {
    cookiePrefix: secure ? "__Host-driftnet" : "driftnet",
    // Or it puts its own in front.
    useSecureCookies: false,
    defaultCookieAttributes: { secure },
  }
}

/** In front of every session's token: Better Auth's own looks like a
 *  passkey's challenge. */
export const SESSION_MARK = "session-"

/** What each of our cookies holds. Our signature doesn't say which one it was
 *  made for, and anybody can get one on a passkey's challenge: under another
 *  one's name it has the wrong shape. */
const SHAPES = {
  session_token: new RegExp(`^${SESSION_MARK}[A-Za-z0-9]{32}$`),
  two_factor: /^2fa-[\w-]{20}$/,
  [CHALLENGE_COOKIE]: /^[\w-]{32}$/,
}

/** Whether the request carries that cookie, signed by us. `secret` is
 *  BETTER_AUTH_SECRET (env.ts). */
async function carries(
  cookie: keyof typeof SHAPES,
  request: Request,
  secret: string | undefined
): Promise<boolean> {
  if (!secret) return false
  const name = `${cookiesOf(request.url).cookiePrefix}.${cookie}`
  const cookies = await parseSigned(
    request.headers.get("cookie") ?? "",
    secret,
    name
  )
  return SHAPES[cookie].test(cookies[name] || "")
}

/**
 * Whether the request carries the cookie of a sign-in that was finished on
 * this browser: one we signed. Not whether that session still counts, so
 * never enough to show data.
 */
export const hasSessionCookie = (
  request: Request,
  secret: string | undefined
) => carries("session_token", request, secret)

/** Whether the password was right on this browser, some time ago. */
export const waitsForCode = (request: Request, secret: string | undefined) =>
  carries("two_factor", request, secret)

/** Whether this browser asked for a passkey's challenge, some time ago. */
export const waitsForPasskey = (request: Request, secret: string | undefined) =>
  carries(CHALLENGE_COOKIE, request, secret)
