import { createSerializationAdapter } from "@tanstack/react-router"

/** What the browser gets of an error on the server: the id of the request,
 *  which finds the real one in the log. */
export class ServerError extends Error {
  readonly requestId: string | null
  constructor(requestId: string | null) {
    super("The server failed to load this page")
    this.requestId = requestId
  }
}

/**
 * Keeps an error's text out of the browser (src/start.ts). When a loader or
 * a server function fails, Start sends the error along, in the page's HTML
 * or in the answer, and its text can hold internals. `logError` keeps the
 * real one, on the server, and says under which id.
 *
 * Only an Error can be told from data here: a thrown string or object passes.
 * Our own code can't throw one (only-throw-error and
 * prefer-promise-reject-errors, vite.config.ts); catch a library's where you
 * call it.
 */
export const hiddenError = (logError: (error: Error) => string | undefined) =>
  createSerializationAdapter({
    key: "driftnet-error",
    test: (value): value is Error => value instanceof Error,
    toSerializable: (error) => logError(error) ?? null,
    fromSerializable: (requestId: string | null) => new ServerError(requestId),
  })
