// What the log hears of a sign-in and of a change to the account (DN-17).
import { log } from "#/modules/foundation"

/** A copy's JSON, or nothing: the answer itself still goes to the browser. */
export async function peek(
  response: Response
): Promise<Record<string, unknown>> {
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => undefined)
  return body !== null && typeof body === "object" ? { ...body } : {}
}

/** `INVALID_CODE` → `invalid-code`: Better Auth's own words, never input. */
const reasonOf = (code: unknown) =>
  typeof code === "string" && /^[A-Z_]{1,60}$/.test(code)
    ? code.toLowerCase().replaceAll("_", "-")
    : "unknown"

export async function reportSignIn(
  response: Response,
  method: "password" | "passkey",
  step: "trusted-device" | "totp" | "backup-code" | "passkey"
) {
  const body = await peek(response)
  if (!response.ok)
    log.warn("foundation.sign-in.failed", {
      method,
      reason: reasonOf(body["code"]),
    })
  else if (body["twoFactorRedirect"])
    log.info("foundation.sign-in.password-accepted")
  else log.info("foundation.sign-in.succeeded", { method, with: step })
}

export async function reportRefused(
  response: Response,
  what: "passkey" | "password" | "backup-codes",
  wanted: string
) {
  const { code } = await peek(response)
  log.warn(`foundation.${what}.refused`, { wanted, reason: reasonOf(code) })
}
