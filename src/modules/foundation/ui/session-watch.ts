// A page opens on the strength of a cookie (ADR 0008). Whether that sign-in
// still counts is asked here, from the page: it may have been signed out from
// another device.
import { signInFor } from "#/lib/sign-in-page"
import { withCookie } from "./cookie-turn"
import { kept } from "./kept"

const OFTEN_ENOUGH = 5 * 60_000

/** The parts of `window` it uses (fakes in the tests). */
type Host = {
  document: Pick<
    Document,
    "addEventListener" | "removeEventListener" | "visibilityState"
  >
  location: Pick<Location, "pathname" | "search" | "replace">
}

/** What the server answers; 0 when it doesn't. */
export async function sessionStatus(): Promise<number> {
  try {
    const answer = await fetch("/api/rpc/foundation/session/current", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    })
    // To its end, or the browser keeps the request open.
    await answer.text()
    return answer.status
  } catch {
    return 0
  }
}

/**
 * Asks when the page opens and when you come back to it, and leaves for the
 * sign-in page when nobody is signed in any more. Any other answer than yes
 * or no is asked again the next time you come back.
 */
export function watchSession(
  { document, location }: Host,
  ask: () => Promise<number> = () => withCookie(sessionStatus)
) {
  let asked = -Infinity
  async function look() {
    const now = Date.now()
    if (document.visibilityState !== "visible" || now - asked < OFTEN_ENOUGH)
      return
    asked = now
    const status = await ask()
    if (status === 401) {
      await kept.forget()
      location.replace(
        signInFor(`${location.pathname}${location.search}`, "signed-out")
      )
    } else if (status !== 200) asked = -Infinity
  }
  const onChange = () => void look()
  onChange()
  document.addEventListener("visibilitychange", onChange)
  return () => document.removeEventListener("visibilitychange", onChange)
}
