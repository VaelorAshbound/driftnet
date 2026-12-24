// One try at a step of signing in (DN-17): what the page sends, and what the
// server's answer means to the person in front of it.
import { inTime } from "#/lib/in-time"
import { TOKEN_HEADER } from "#/lib/turnstile"

const PATHS = {
  password: "/api/auth/sign-in/email",
  code: "/api/auth/two-factor/verify-totp",
  backup: "/api/auth/two-factor/verify-backup-code",
}
export type Step = keyof typeof PATHS

export type Tried = {
  password: { email: string; password: string }
  code: { code: string; trustDevice: boolean }
  backup: { code: string }
}

export type Answer =
  /** Signed in; the password was right and a code comes next; what was
   *  typed is wrong. */
  | { kind: "done" | "code" | "wrong" }
  /** The password step was too long ago; or too many codes were wrong. */
  | { kind: "expired" | "used-up" }
  /** Turnstile said no; nothing we know of came back. */
  | { kind: "not-human" | "failed" }
  | { kind: "limited"; seconds: number }

/** Better Auth's error codes. Any it isn't listed for is a failed try. */
const REFUSALS = new Map<unknown, Answer>([
  ["INVALID_EMAIL_OR_PASSWORD", { kind: "wrong" }],
  ["INVALID_EMAIL", { kind: "wrong" }],
  ["INVALID_CODE", { kind: "wrong" }],
  ["INVALID_BACKUP_CODE", { kind: "wrong" }],
  ["INVALID_TWO_FACTOR_COOKIE", { kind: "expired" }],
  ["TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE", { kind: "used-up" }],
  ["MISSING_RESPONSE", { kind: "not-human" }],
  ["VERIFICATION_FAILED", { kind: "not-human" }],
])

/** Checking a password is slow on purpose, and the database may be asleep. */
const PATIENCE = 20_000

export type Send = (
  url: string,
  init: { method: "POST"; headers: Record<string, string>; body: string }
) => Promise<Response>

async function meaning(response: Response): Promise<Answer> {
  if (response.status === 429) {
    const seconds = Number(response.headers.get("retry-after"))
    return { kind: "limited", seconds: seconds > 0 ? seconds : 60 }
  }
  const json: unknown = await response.json()
  const body: { code?: unknown } = { ...(json as object | null) }
  if (!response.ok) return REFUSALS.get(body.code) ?? { kind: "failed" }
  if ("twoFactorRedirect" in body) return { kind: "code" }
  return { kind: "user" in body ? "done" : "failed" }
}

export async function ask<S extends Step>(
  step: S,
  tried: Tried[S],
  token?: string,
  send: Send = (url, init) => fetch(url, init)
): Promise<Answer> {
  try {
    const answer = send(PATHS[step], {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token && { [TOKEN_HEADER]: token }),
      },
      body: JSON.stringify(tried),
    })
    return await inTime(answer.then(meaning), PATIENCE)
  } catch {
    return { kind: "failed" }
  }
}
