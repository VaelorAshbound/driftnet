// Better Auth's answer to one request (src/server/auth.ts lets it through),
// with what must happen in the same breath.
import { z } from "zod"
import { createAuth, type AuthConfig } from "./auth.ts"
import type { AuthQueries } from "./adapter.ts"
import { signOutEverywhere, signOutOthers } from "./devices.ts"
import { isResetLink } from "./links.ts"
import { withNewPassword } from "./password.ts"
import { secondStep } from "./second-step.ts"
import { readSession } from "./session.ts"

/** Nothing else, and above all not the library's `revokeOtherSessions`: it
 *  would sign this device out too, and answer 500 with the password saved. */
const NewPassword = z.strictObject({
  currentPassword: z.string(),
  newPassword: z.string(),
  /** "Sign out my other devices", ticked beside it. */
  signOutOthers: z.boolean().default(false),
})

const NewByLink = z.strictObject({ token: z.string(), newPassword: z.string() })

const bodyOf = (request: Request): Promise<unknown> =>
  request
    .clone()
    .json()
    .catch(() => null)
const no = (code: string) => Response.json({ code }, { status: 400 })

/** Anybody may ask this. So the turn that a sign-in's code needs too is only
 *  taken for a link that is one; whether it still is, Better Auth looks. */
async function resetPassword(
  { db }: AuthConfig,
  request: Request,
  ask: (db: AuthQueries) => Promise<Response>
): Promise<Response> {
  const typed = NewByLink.safeParse(await bodyOf(request))
  if (!typed.success) return no("VALIDATION_ERROR")
  if (!(await isResetLink(db, typed.data.token))) return no("INVALID_TOKEN")
  return withNewPassword(db, ask, signOutEverywhere)
}

async function changePassword(
  config: AuthConfig,
  request: Request,
  ask: (db: AuthQueries) => Promise<Response>
): Promise<Response> {
  const typed = NewPassword.safeParse(await bodyOf(request))
  if (!typed.success) return no("VALIDATION_ERROR")
  const { session } = typed.data.signOutOthers
    ? await readSession(config, request)
    : {}
  return withNewPassword(config.db, ask, async (tx) => {
    if (session) await signOutOthers(tx, session)
  })
}

export async function handleAuth(
  config: AuthConfig,
  request: Request
): Promise<Response> {
  const { origin, pathname } = new URL(request.url)
  const ask = (db: AuthQueries) =>
    createAuth({ ...config, db }, origin).handler(request)
  if (pathname.startsWith("/api/auth/two-factor/"))
    return secondStep(config.db, request, ask)

  switch (pathname) {
    case "/api/auth/reset-password":
      return resetPassword(config, request, ask)
    case "/api/auth/change-password":
      return changePassword(config, request, ask)
    default:
      return ask(config.db)
  }
}
