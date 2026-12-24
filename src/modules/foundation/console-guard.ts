// What libraries print by themselves (DN-39). TanStack Start, React and the
// router write raw errors to the console: a crash while a page is drawn, a
// failing head(), a call to an unknown server function. Raw means unredacted
// and without a request id, so the Worker's console passes through here:
// our own lines (log.ts) go on as they are, anything else becomes one.
import { isNotFound, isRedirect } from "@tanstack/react-router"
import { redactMessage } from "#/lib/redact.ts"
import { alreadyLogged, isOwnLine, log } from "./log.ts"
import { pageFailed } from "./request-id.ts"

/** How the router names an error of React's while it draws a page
 *  (renderRouterToStream). */
const DRAWING = /^Error in renderTo/

const LEVELS = {
  debug: "debug",
  log: "info",
  info: "info",
  warn: "warn",
  error: "error",
} as const

/** Guards the console, once per Worker (src/server.ts); undone by calling
 *  what it returns. */
export function guardConsole(): () => void {
  const methods = Object.keys(LEVELS) as (keyof typeof LEVELS)[]
  const undo = methods.map((method) => {
    const print = console[method]
    console[method] = (...given: unknown[]) => {
      if (isOwnLine(given[0])) return print.apply(console, given)
      const [first, thrown] = given
      const words = typeof first === "string" ? first : ""
      // Not found and elsewhere are thrown too, and nothing has failed.
      if (DRAWING.test(words) && !isNotFound(thrown) && !isRedirect(thrown)) {
        // Whoever logged its error before: this says that the page is gone.
        pageFailed()
        return log.error("foundation.page.failed", { error: thrown })
      }
      const error = given.find((value) => value instanceof Error)
      if (error && alreadyLogged(error)) return
      // Only its words: objects beside them can hold anything.
      log[LEVELS[method]]("foundation.library.reported", {
        text: redactMessage(words),
        error,
      })
    }
    return () => {
      console[method] = print
    }
  })
  return () => {
    for (const each of undo) each()
  }
}
