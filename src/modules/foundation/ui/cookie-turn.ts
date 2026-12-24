// Confirming that it's you is a new sign-in, which takes the old one's place
// (DN-19). A question still on its way with the old cookie would come back as
// "signed out", and that answer clears the new cookie: so they take turns.
import { inTime } from "#/lib/in-time"

const asked = new Set<Promise<unknown>>()
let replacing: Promise<unknown> = Promise.resolve()
const listeners = new Set<() => void>()

/** For what is asked with the session's cookie: after a new sign-in. */
export async function withCookie<T>(ask: () => Promise<T>): Promise<T> {
  let turn
  // Another sign-in may have started while this one was waited for.
  do await (turn = replacing)
  while (turn !== replacing)
  const answer = ask()
  asked.add(answer)
  try {
    return await answer
  } finally {
    asked.delete(answer)
  }
}

/** For the call that brings a new one: after all that was asked, but one
 *  that hangs doesn't hold it up for long. */
export function newCookie<T>(signIn: () => Promise<T>): Promise<T> {
  const signedIn = inTime(Promise.allSettled(asked), 5000)
    .catch(() => undefined)
    .then(signIn)
  replacing = signedIn.then(
    () => {
      for (const listener of listeners) listener()
    },
    () => undefined
  )
  return signedIn
}

/** Tells when this browser may be signed in anew, whichever card asked. */
export function onNewCookie(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
