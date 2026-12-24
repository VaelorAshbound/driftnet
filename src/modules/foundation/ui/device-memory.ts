// What this device remembers about signing in (DN-18): only so that the
// sign-in screen can start where you left off, never who you are.
const LAST = "driftnet.last-sign-in"
const PASSKEY = "driftnet.passkey"

export type LastSignIn = "passkey" | "password"

/** Storage can be refused (private mode, blocked): then it forgets. */
function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, value)
  } catch {
    // Not worth a word to the owner.
  }
}

export const deviceMemory = {
  /** How somebody last signed in here; nothing if nobody did. */
  last(): LastSignIn | null {
    const kept = read(LAST)
    return kept === "passkey" || kept === "password" ? kept : null
  },
  signedIn(how: LastSignIn) {
    write(LAST, how)
    if (how === "passkey") write(PASSKEY, "used")
  },
  /** Whether this device has one, as far as it knows. */
  hasPasskey: () => ["used", "added"].includes(read(PASSKEY) ?? ""),
  /** Whether to offer a passkey: not to who has one here, or said no. */
  mayOffer: () => read(PASSKEY) === null,
  passkeyAdded: () => write(PASSKEY, "added"),
  passkeyGone: () => write(PASSKEY, null),
  offerDeclined: () => write(PASSKEY, "declined"),
}
