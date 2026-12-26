// One call to /api/auth/* from a screen (DN-17, DN-18), and what a no means
// to the person in front of it.
import { inTime } from "#/lib/in-time"

export type Refused =
  /** What was typed is wrong; in these fields, where our server says so. */
  | { kind: "wrong"; fields?: string[] }
  /** An `idempotencyKey` that came with something else before. */
  | { kind: "used-key" }
  /** The step before was too long ago; or too many codes were wrong. */
  | { kind: "expired" | "used-up" }
  /** Turnstile said no; nothing we know of came back. */
  | { kind: "not-human" | "failed" }
  /** The code for asking didn't come. */
  | { kind: "not-loaded" }
  /** Driftnet doesn't have this passkey (any more). */
  | { kind: "unknown-passkey" }
  /** Signed in too long ago for this; or not at all. */
  | { kind: "not-fresh" | "signed-out" }
  /** It changed in the meantime; or it isn't there (any more). */
  | { kind: "conflict" | "missing" }
  | { kind: "limited"; seconds: number }

/** What to say while the server takes no tries. */
export const tooManyTries = (minutes: number) =>
  `Too many tries. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`

/** Better Auth's error codes. Any it isn't listed for is a failed try. */
const REFUSALS = new Map<unknown, Refused>([
  ["INVALID_EMAIL_OR_PASSWORD", { kind: "wrong" }],
  ["INVALID_EMAIL", { kind: "wrong" }],
  // The one of now, asked again before a change.
  ["INVALID_PASSWORD", { kind: "wrong" }],
  // Its rules for an address are stricter than the page's.
  ["VALIDATION_ERROR", { kind: "wrong" }],
  ["INVALID_CODE", { kind: "wrong" }],
  ["INVALID_BACKUP_CODE", { kind: "wrong" }],
  ["INVALID_TWO_FACTOR_COOKIE", { kind: "expired" }],
  ["CHALLENGE_NOT_FOUND", { kind: "expired" }],
  // A reset link that was used, or is older than an hour.
  ["INVALID_TOKEN", { kind: "expired" }],
  ["TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE", { kind: "used-up" }],
  ["MISSING_RESPONSE", { kind: "not-human" }],
  ["VERIFICATION_FAILED", { kind: "not-human" }],
  ["PASSKEY_NOT_FOUND", { kind: "unknown-passkey" }],
  ["SESSION_NOT_FRESH", { kind: "not-fresh" }],
  ["UNAUTHORIZED", { kind: "signed-out" }],
])

/** Checking a password is slow on purpose, and the database may be asleep. */
const PATIENCE = 20_000

export type Send = (
  url: string,
  init: {
    method: "GET" | "POST"
    headers?: Record<string, string>
    body?: string
  }
) => Promise<Response>

/** The answer's JSON, or why there is none. */
export type Answered = { body: unknown } | { refused: Refused }

async function read(response: Response): Promise<Answered> {
  if (response.status === 429) {
    const seconds = Number(response.headers.get("retry-after"))
    return { refused: { kind: "limited", seconds: seconds > 0 ? seconds : 60 } }
  }
  const body: unknown = await response.json()
  if (response.ok) return { body }
  const { code } = { ...(body as { code?: unknown } | null) }
  return { refused: REFUSALS.get(code) ?? { kind: "failed" } }
}

/** `body`: sent as JSON; without one it only asks. */
export async function callAuth(
  path: string,
  body?: object,
  headers: Record<string, string> = {},
  send: Send = (url, init) => fetch(url, init)
): Promise<Answered> {
  try {
    const answer = send(
      `/api/auth${path}`,
      body
        ? {
            method: "POST",
            headers: { "content-type": "application/json", ...headers },
            body: JSON.stringify(body),
          }
        : { method: "GET" }
    )
    return await inTime(answer.then(read), PATIENCE)
  } catch {
    return { refused: { kind: "failed" } }
  }
}
