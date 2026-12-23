import { createSerializationAdapter } from "@tanstack/react-router"

/**
 * Keeps an error's text out of the page. When a loader fails on the server,
 * the router writes the error into the HTML for the browser to pick up, and
 * its text can hold internals (src/start.ts, serializationAdapters). The
 * browser gets a plain one instead, enough to draw the error card; `keep`
 * gets the real one, on the server.
 */
export const hiddenError = (keep: (error: Error) => void) =>
  createSerializationAdapter({
    key: "driftnet-error",
    test: (value): value is Error => value instanceof Error,
    toSerializable: (error) => {
      keep(error)
      return null
    },
    fromSerializable: () => new Error("The server failed to load this page"),
  })
