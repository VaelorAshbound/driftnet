// The quick look at who is asking, for pages (DN-17, ADR 0008). For data,
// session.ts asks the database.
import { parseSigned } from "hono/utils/cookie"

export const COOKIE_PREFIX = "driftnet"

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
  // As Better Auth names it. Over https only the browser's guarded name
  // counts: any site next door can set the other.
  const secure = request.url.startsWith("https:") ? "__Secure-" : ""
  const name = `${secure}${COOKIE_PREFIX}.session_token`
  const cookies = await parseSigned(
    request.headers.get("cookie") ?? "",
    secret,
    name
  )
  return Boolean(cookies[name])
}
