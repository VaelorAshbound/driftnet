// One try at a step of signing in (DN-17): what the page sends, and what the
// server's answer means to the person in front of it.
import { TOKEN_HEADER } from "#/lib/turnstile"
import { callAuth, type Refused, type Send } from "../auth-call"

const PATHS = {
  password: "/sign-in/email",
  code: "/two-factor/verify-totp",
  backup: "/two-factor/verify-backup-code",
  forgot: "/request-password-reset",
}
export type Step = keyof typeof PATHS

export type Tried = {
  password: { email: string; password: string }
  code: { code: string; trustDevice: boolean }
  backup: { code: string }
  forgot: { email: string }
}

/** Signed in; the password was right and a code comes next; a link goes out,
 *  if that was the owner's email. */
export type Answer = { kind: "done" | "code" | "sent" } | Refused

export async function ask<S extends Step>(
  step: S,
  tried: Tried[S],
  token?: string,
  send?: Send
): Promise<Answer> {
  const answer = await callAuth(
    PATHS[step],
    tried,
    token ? { [TOKEN_HEADER]: token } : {},
    send
  )
  if ("refused" in answer) return answer.refused
  const body = { ...(answer.body as object | null) }
  if ("twoFactorRedirect" in body) return { kind: "code" }
  if ("user" in body) return { kind: "done" }
  return { kind: step === "forgot" && "status" in body ? "sent" : "failed" }
}
