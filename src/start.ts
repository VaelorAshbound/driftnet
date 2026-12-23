import {
  createCsrfMiddleware,
  createIsomorphicFn,
  createStart,
} from "@tanstack/react-start"
import { currentLogContext, log } from "#/modules/foundation"
import { hiddenError } from "#/modules/foundation/ui/hidden-error"

// Why a page failed on the server: the page itself only gets the id.
const logServerError = createIsomorphicFn().server((error: Error) => {
  log.error("foundation.page.failed", { error })
  return currentLogContext().requestId
})

/** TanStack Start's options, for the server and the browser alike. */
export const startInstance = createStart(() => ({
  // Start's own default, gone as soon as this file exists: no other site can
  // call a server function.
  requestMiddleware: [
    createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === "serverFn" }),
  ],
  serializationAdapters: [hiddenError(logServerError)],
}))
