// The passkey's code comes when it is wanted (DN-18): on a device where
// somebody signed in before, or at the press of its button. The sign-in
// page's first visit does without (.size-limit.mjs).
import type { Ask, PasskeyAnswer } from "./passkey"

const load = () => import("./passkey")

/** It didn't come: no connection, or an update took its place meanwhile. */
const missing = (): PasskeyAnswer => ({ kind: "failed" })

/** What the screens do with this device's passkeys (fakes in their tests). */
export const devicePasskeys = {
  signIn: (ask: Ask, how?: { autofill?: boolean }): Promise<PasskeyAnswer> =>
    load().then((it) => it.signInWithPasskey(ask, how), missing),
  add: (ask: Ask): Promise<PasskeyAnswer> =>
    load().then((it) => it.addPasskey(ask), missing),
  /** Asks the device to stop offering one that is gone. */
  forget: (credentialId: string): Promise<void> =>
    load().then(
      (it) => it.forget(credentialId),
      () => undefined
    ),
  /** Whether the email field's list can offer one. */
  canAutofill: async () => (await load()).browserSupportsWebAuthnAutofill(),
  /** Whether this device itself can check a finger, a face or a PIN. */
  checksFingers: async () => (await load()).platformAuthenticatorIsAvailable(),
}
