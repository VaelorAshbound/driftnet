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

/** What one of our cookies holds, when the signature is ours. `secret` is
 *  BETTER_AUTH_SECRET (env.ts). */
async function signedCookie(
  request: Request,
  secret: string | undefined,
  cookie: "session_token" | "two_factor"
): Promise<string> {
  if (!secret) return ""
  const name = `${cookiesOf(request.url).cookiePrefix}.${cookie}`
  const cookies = await parseSigned(
    request.headers.get("cookie") ?? "",
    secret,
    name
  )
  return cookies[name] || ""
}

/**
 * Whether the request carries the cookie of a sign-in that was finished on
 * this browser: one we signed. Not whether that session still counts, so
 * never enough to show data.
 */
export const hasSessionCookie = async (
  request: Request,
  secret: string | undefined
) => TOKEN.test(await signedCookie(request, secret, "session_token"))

/** Whether the password was right on this browser, some time ago. */
export const waitsForCode = async (
  request: Request,
  secret: string | undefined
) => (await signedCookie(request, secret, "two_factor")) !== ""
