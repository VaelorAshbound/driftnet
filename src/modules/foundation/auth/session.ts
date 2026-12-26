// Who is asking (DN-17): the owner's session, read from the request's cookie
// and looked up in the database every time, so signing out counts at once.
import { isAPIError } from "better-auth/api"
import { OwnerSession } from "../contract.ts"
import { createAuth, type AuthConfig } from "./auth.ts"
import { hasSessionCookie } from "./cookie.ts"

export type SessionCheck = {
  /** Nothing: nobody is signed in. */
  session?: OwnerSession
  /** For the answer: a session in use is renewed, a dead one's cookie goes. */
  cookies: string[]
}

/** `isRenewed: false`: for a page that is on its way already, and can't take
 *  the renewed cookie along. The session would go on without its browser. */
export async function readSession(
  config: AuthConfig,
  request: Request,
  { isRenewed = true }: { isRenewed?: boolean } = {}
): Promise<SessionCheck> {
  const auth = createAuth(config, new URL(request.url).origin)
  // Better Auth would look for any value we signed (cookie.ts).
  if (!(await hasSessionCookie(request, config.secret))) return { cookies: [] }
  try {
    const { headers, response } = await auth.api.getSession({
      headers: request.headers,
      query: { disableRefresh: !isRenewed },
      returnHeaders: true,
    })
    return {
      cookies: headers.getSetCookie(),
      session: response
        ? OwnerSession.parse({
            ownerId: response.session.userId,
            sessionId: response.session.id,
            method: response.session.method,
            expiresAt: response.session.expiresAt,
          })
        : undefined,
    }
  } catch (error) {
    // Signed out elsewhere while this one was being renewed.
    if (isAPIError(error) && error.statusCode === 401) return { cookies: [] }
    throw error
  }
}
