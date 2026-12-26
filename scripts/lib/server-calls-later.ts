import type { Plugin } from "vite"

const REAL = /\/start-client-core\/dist\/esm\/client-rpc\/serverFnFetcher\.js$/
const CALLER = /\/client-rpc\/createClientRpc\.js$/
const LATER = "\0driftnet:server-calls-later"

/**
 * TanStack Start puts the code that calls a server function on every page,
 * with the whole reader and writer of its format (seroval), also in an app
 * that has no server function, like this one. The call is asynchronous, so
 * the code can come with the first one (DN-89).
 */
export function serverCallsLater(): Plugin {
  let real: string | undefined
  return {
    name: "driftnet:server-calls-later",
    apply: "build",
    enforce: "pre",
    applyToEnvironment: ({ name }) => name === "client",
    resolveId: {
      filter: { id: /serverFnFetcher\.js$/ },
      async handler(source, importer, options) {
        if (!importer || !CALLER.test(importer)) return
        const found = await this.resolve(source, importer, options)
        if (!found || !REAL.test(found.id)) return
        real = found.id
        return LATER
      },
    },
    // Without this, an update could put it all back and nobody would see.
    buildEnd(error) {
      if (!error && !real)
        this.error(
          "TanStack Start calls server functions from a new place: update scripts/lib/server-calls-later.ts"
        )
    },
    load: {
      filter: { id: /driftnet:server-calls-later$/ },
      handler: () =>
        `export const serverFnFetcher = async (...args) =>
  (await import(${JSON.stringify(real)})).serverFnFetcher(...args)`,
    },
  }
}
