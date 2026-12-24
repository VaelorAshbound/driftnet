// Signing in with a passkey (DN-18): one takes the place of the password and
// the code together, so the device has to know who holds it.
import { getAuthenticatorName, passkey } from "@better-auth/passkey"
import { z } from "zod"

/** The challenge's cookie, after our prefix. */
export const CHALLENGE_COOKIE = "passkey"

export const passkeysFor = (origin: string) =>
  passkey({
    rpID: new URL(origin).hostname,
    rpName: "Driftnet",
    origin,
    authenticatorSelection: {
      // Kept on the device with the owner's name: no email to type first.
      residentKey: "required",
      // A finger, a face or a PIN, every time. The plugin's own default also
      // takes a key that was only touched.
      userVerification: "required",
    },
    advanced: { webAuthnChallengeCookie: CHALLENGE_COOKIE },
  })

const ANSWERED = new Set([
  "/passkey/verify-registration",
  "/passkey/verify-authentication",
])
/** A device's answer and nothing beside it, as our pages send it. The plugin
 *  takes more (`createSession`), and looks for any id: the database fails on
 *  some. */
const Answer = z.strictObject({
  response: z.looseObject({ id: z.string().regex(/^[\w-]+$/) }),
})

/** Whether the call holds what our pages don't send. */
export const isOdd = (path: string, body: unknown) =>
  ANSWERED.has(path) && !Answer.safeParse(body).success

const Stored = z.object({
  id: z.string(),
  name: z.string().nullish(),
  aaguid: z.string().nullish(),
  credentialID: z.string(),
  createdAt: z.iso.datetime(),
})

/** One of the owner's passkeys, as their page gets it. */
export type PasskeyRow = {
  id: string
  name: string
  credentialId: string
  createdAt: string
}

/** What the page needs of Better Auth's list, oldest first. One without a
 *  name of its own goes by the app that keeps it, if we know that one. */
export const passkeyRows = (list: unknown): PasskeyRow[] =>
  z
    .array(Stored)
    .parse(list)
    .map(({ id, name, aaguid, credentialID, createdAt }) => ({
      id,
      name: name || getAuthenticatorName(aaguid) || "Passkey",
      credentialId: credentialID,
      createdAt,
    }))
    .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))
