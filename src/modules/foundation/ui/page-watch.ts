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

/** Whether leaving would lose something, asked of each part of the page. */
const typed = new Set<() => boolean>()

/** Those that come along to every screen: a change of screen doesn't ask. */
const carried = new Set<() => boolean>()

/** As an effect, where something is typed or shown only once.
 *  `onEveryScreen`: it isn't lost on another screen, only with the page. */
export function staysFor(
  hasSomething: () => boolean,
  { onEveryScreen = false } = {}
): () => void {
  typed.add(hasSomething)
  if (onEveryScreen) carried.add(hasSomething)
  return () => {
    typed.delete(hasSomething)
    carried.delete(hasSomething)
  }
}

/** Whether loading the page again would lose something without a question. */
export const carriesWords = () =>
  [...carried].some((hasSomething) => hasSomething())

/** The toast that says so. It comes only when it is needed. */
let said: Promise<typeof import("./signed-out")> | undefined

/** Whether the page says so now. Not only session-watch.ts finds out. */
export const saysSignedOut = () => said !== undefined

/** Nobody is signed in any more: to the sign-in page, which leads back here.
 *  Not while that would lose something (DN-51): then the page stays, and says
 *  what to do. Whether it leaves. */
export function leaveSignedOut(
  on: Pick<PageHost, "location"> | undefined
): boolean {
  if ([...typed].some((hasSomething) => hasSomething())) {
    said ??= import("./signed-out")
    said.then(
      ({ saySignedOut }) => saySignedOut(),
      // Its file didn't come: the next one to find out tries again.
      () => (said = undefined)
    )
    return false
  }
  const { pathname, search } = on?.location ?? { pathname: "/", search: "" }
  on?.location.replace(signInFor(`${pathname}${search}`, "signed-out"))
  return true
}

/** You are, or are again: what was said about it is over. */
export function stillSignedIn() {
  said?.then(
    ({ saySignedIn }) => saySignedIn(),
    () => {}
  )
  said = undefined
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
