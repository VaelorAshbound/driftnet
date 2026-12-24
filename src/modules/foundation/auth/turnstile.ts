// Better Auth's side of Turnstile (DN-17).
import { captcha } from "better-auth/plugins/captcha"
import { LIVE_HOST, SIGN_IN_ACTION, TEST_SECRET_KEY } from "#/lib/turnstile.ts"

/** Every guess at the password needs a fresh token from Turnstile, made for
 *  this step on this site. The published test key says yes to any, and its
 *  answers name neither: on the live app it counts as no key at all. */
export function turnstile(secretKey: string, origin: string) {
  const { hostname } = new URL(origin)
  const isTest = secretKey === TEST_SECRET_KEY
  return captcha({
    provider: "cloudflare-turnstile",
    endpoints: ["/sign-in/email", "/request-password-reset"],
    secretKey:
      isTest && hostname.replace(/\.$/, "") === LIVE_HOST ? "" : secretKey,
    ...(!isTest && {
      expectedAction: SIGN_IN_ACTION,
      allowedHostnames: [hostname],
    }),
  })
}
