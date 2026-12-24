// The quick look at who is asking, for pages (DN-17, ADR 0008). For data,
// session.ts asks the database.
import { parseSigned } from "hono/utils/cookie"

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

/** A session's token, as Better Auth makes them. What it signs in its other
 *  cookies never looks like one, and the signature doesn't say whose it is:
 *  the one that waits for the code could be sent under the session's name. */
const TOKEN = /^[A-Za-z0-9]{32}$/

/**
 * Whether the request carries the cookie of a sign-in that was finished on
 * this browser: one we signed. Not whether that session still counts, so
 * never enough to show data.
 */
export async function hasSessionCookie(
  request: Request,
  /** BETTER_AUTH_SECRET (env.ts). */
  secret: string | undefined
): Promise<boolean> {
  if (!secret) return false
  const name = `${cookiesOf(request.url).cookiePrefix}.session_token`
  const cookies = await parseSigned(
    request.headers.get("cookie") ?? "",
    secret,
    name
  )
  return TOKEN.test(String(cookies[name]))
}
