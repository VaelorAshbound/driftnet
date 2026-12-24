// The words of the sign-in screen for what is in the way (DN-17,
// docs/design/screens.md §2).
import { tooManyTries } from "../auth-call"

/** Why you are here again, or the last try didn't get in. What is wrong with
 *  a field is said there. */
export type Trouble =
  | "signed-out"
  | "expired"
  | "used-up"
  | "not-human"
  | "failed"
  /** No trouble any more: the wait after too many tries is over. */
  | "waited"
  /** What came of a passkey: nobody's fault, but you're not in yet. */
  | "cancelled"
  | "no-passkeys"
  | "unknown-passkey"
  | "not-added"

export type Note = {
  icon: "offline" | "wait" | "check" | "passkey" | "warning"
  text: string
  /** Nothing you do in the form can help: the button is off meanwhile. */
  off: boolean
}

const TROUBLES = {
  "signed-out": "You were signed out on this device.",
  expired: "That took too long. Sign in again.",
  "used-up": "Too many wrong codes. Sign in again.",
  "not-human":
    "The check that you’re a person didn’t work. Try again, or reload the page.",
  failed: "That didn’t go through. Try again.",
  waited: "You can try again now.",
  cancelled: "Nothing changed. Try again, or use your password.",
  "no-passkeys": "This browser can’t use passkeys. Use your password.",
  "unknown-passkey":
    "Driftnet doesn’t have this passkey any more. Use your password, then add a new one.",
  "not-added": "Nothing was added. Try again, or choose Not now.",
} satisfies Record<Trouble, string>

const ICONS: Partial<Record<Trouble, Note["icon"]>> = {
  waited: "wait",
  "not-added": "passkey",
}

/** What came of a passkey: said under its own button. */
export const passkeyNote = (trouble: Trouble): Note => ({
  icon: "passkey",
  text: TROUBLES[trouble],
  off: false,
})

/** Why you are at the password (again). The field you start in says it too:
 *  the note comes after both fields, and is there before you are. */
export const broughtHere = (trouble: Trouble | null) =>
  trouble === "signed-out" || trouble === "expired" || trouble === "used-up"

const off = (icon: Note["icon"], text: string): Note => ({
  icon,
  text,
  off: true,
})

export function noteFor({
  step,
  offline,
  minutes,
  asking,
  trouble,
}: {
  step?: string
  offline: boolean
  /** Until the server takes tries again. */
  minutes: number
  /** Turnstile shows its box. */
  asking: boolean
  trouble: Trouble | null
}): Note | null {
  if (offline)
    return off(
      "offline",
      `${step === "offer" ? "Adding a passkey" : "Signing in"} needs a connection.`
    )
  if (minutes > 0) return off("wait", tooManyTries(minutes))
  if (asking) return off("check", "One quick check that you’re a person.")
  if (!trouble) return null
  const icon = ICONS[trouble] ?? "warning"
  return { icon, text: TROUBLES[trouble], off: false }
}

export const minutesUntil = (until: number, now: number) =>
  Math.max(0, Math.ceil((until - now) / 60_000))

export function emailProblem(typed: string): string | undefined {
  if (!typed) return "Enter your email."
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed))
    return "That doesn’t look like an email address."
  return undefined
}
