// What a screen does with passkeys (DN-18): the browser asks for the finger
// or the PIN, our server for the rest. Screens get it from device-passkeys.ts.
import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  WebAuthnAbortService,
} from "@simplewebauthn/browser"
import { newCookie } from "./cookie-turn"
import { callAuth, type Refused } from "./auth-call"
import { errorReporter, toReport } from "./error-reporting"

export {
  browserSupportsWebAuthnAutofill,
  platformAuthenticatorIsAvailable,
} from "@simplewebauthn/browser"

export type PasskeyAnswer =
  | { kind: "done" }
  /** The owner, or the browser after a while: it doesn't say which, nor
   *  whether there was a passkey to choose. */
  | { kind: "cancelled" }
  /** This device has one for Driftnet already. */
  | { kind: "here-already" }
  /** This browser can't. */
  | { kind: "no-passkeys" }
  | Refused

/** What the browser says when it ends without an answer. */
const ENDINGS = new Map<unknown, PasskeyAnswer>([
  ["NotAllowedError", { kind: "cancelled" }],
  ["AbortError", { kind: "cancelled" }],
  ["InvalidStateError", { kind: "here-already" }],
])

function ending(error: unknown): PasskeyAnswer {
  const known = ENDINGS.get(error instanceof Error ? error.name : undefined)
  if (known) return known
  // One we don't know is ours to look into.
  const { pathname } = window.location
  void errorReporter.report(toReport("error", error, pathname))
  return { kind: "failed" }
}

/** The one before, until its challenge is here: each takes the place of the
 *  last one's, so they may not cross. */
let before: Promise<unknown> = Promise.resolve()

type Ceremony = {
  /** Where the challenge comes from, and where the answer goes. */
  from: string
  to: string
  start: (options: never) => Promise<{ id: string }>
}

export type Ask = {
  /** Aborted when the owner cancels, or does something else. */
  signal: AbortSignal
  /** The device has answered, with this passkey: from here on it is our
   *  server's turn. */
  onAnswered: (credentialId: string) => void
}

async function ceremony(
  { from, to, start }: Ceremony,
  { signal, onAnswered }: Ask
): Promise<PasskeyAnswer> {
  const asked = before.then(() => callAuth(from))
  before = asked
  const options = await asked
  if (signal.aborted) return { kind: "cancelled" }
  if ("refused" in options) return options.refused
  const stop = () => WebAuthnAbortService.cancelCeremony()
  signal.addEventListener("abort", stop, { once: true })
  let response: { id: string }
  try {
    response = await start(options.body as never)
  } catch (error) {
    return ending(error)
  } finally {
    // Or it would stop the next one.
    signal.removeEventListener("abort", stop)
  }
  onAnswered(response.id)
  const answer = await newCookie(() => callAuth(to, { response }))
  if (!("refused" in answer)) return { kind: "done" }
  if (answer.refused.kind === "unknown-passkey") await forget(response.id)
  return answer.refused
}

/** `autofill`: only offered in the email field's list, until it is chosen. */
export async function signInWithPasskey(
  ask: Ask,
  { autofill = false } = {}
): Promise<PasskeyAnswer> {
  if (!browserSupportsWebAuthn()) return { kind: "no-passkeys" }
  return ceremony(
    {
      from: "/passkey/generate-authenticate-options",
      to: "/passkey/verify-authentication",
      start: (optionsJSON) =>
        startAuthentication({ optionsJSON, useBrowserAutofill: autofill }),
    },
    ask
  )
}

export async function addPasskey(ask: Ask): Promise<PasskeyAnswer> {
  if (!browserSupportsWebAuthn()) return { kind: "no-passkeys" }
  return ceremony(
    {
      from: "/passkey/generate-register-options",
      to: "/passkey/verify-registration",
      start: (optionsJSON) => startRegistration({ optionsJSON }),
    },
    ask
  )
}

/** Asks the device to stop offering a passkey that Driftnet no longer takes.
 *  Newer browsers can; in the others it stays in the list. */
export async function forget(credentialId: string): Promise<void> {
  const { PublicKeyCredential: api, location } = window as unknown as {
    PublicKeyCredential?: {
      signalUnknownCredential?: (which: {
        rpId: string
        credentialId: string
      }) => Promise<void>
    }
    location: Location
  }
  await api
    ?.signalUnknownCredential?.({ rpId: location.hostname, credentialId })
    .catch(() => undefined)
}
