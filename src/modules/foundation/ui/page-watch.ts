// What a page with things from our server watches (DN-19, DN-21).
import { signInFor } from "#/lib/sign-in-page"

/** The parts of `window` it uses (fakes in the tests). */
export type PageHost = Pick<
  EventTarget,
  "addEventListener" | "removeEventListener"
> & {
  navigator: { onLine: boolean }
  location: Pick<Location, "pathname" | "search" | "replace">
  document: Pick<
    Document,
    "addEventListener" | "removeEventListener" | "visibilityState"
  >
}

/** Nobody is signed in any more: to the sign-in page, which leads back here. */
export function leaveSignedOut(on: Pick<PageHost, "location"> | undefined) {
  const { pathname, search } = on?.location ?? { pathname: "/", search: "" }
  on?.location.replace(signInFor(`${pathname}${search}`, "signed-out"))
}

/** `false`: it didn't come. */
type Look = () => Promise<boolean>

/** Those of the pages that are open. */
const looks = new Set<Look>()

/** Refresh, by hand (update.ts). Whether all of it came. */
export async function lookAgain(): Promise<boolean> {
  const came = await Promise.all([...looks].map((look) => look()))
  return !came.includes(false)
}

/** Says whether there is a connection, now and whenever that changes.
 *  `look`: ask for what to show; right after, and when you come back. */
export function watchPage(
  on: PageHost,
  { offline, look }: { offline: (is: boolean) => void; look: Look }
): () => void {
  const lookIfSeen = () => {
    if (on.document.visibilityState === "visible") void look()
  }
  const connection = () => {
    offline(!on.navigator.onLine)
    lookIfSeen()
  }
  connection()
  looks.add(look)
  on.addEventListener("online", connection)
  on.addEventListener("offline", connection)
  on.document.addEventListener("visibilitychange", lookIfSeen)
  return () => {
    looks.delete(look)
    on.removeEventListener("online", connection)
    on.removeEventListener("offline", connection)
    on.document.removeEventListener("visibilitychange", lookIfSeen)
  }
}
