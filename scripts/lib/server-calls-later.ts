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
        real = (await this.resolve(source, importer, options))?.id
        return real && LATER
      },
    },
    load: {
      filter: { id: /driftnet:server-calls-later$/ },
      handler: () =>
        `export const serverFnFetcher = async (...args) =>
  (await import(${JSON.stringify(real)})).serverFnFetcher(...args)`,
    },
    // Without this, an update could put it back on every page, by another
    // name or another way in, and nobody would see.
    generateBundle(_options, bundle) {
      const files = Object.values(bundle).filter((f) => f.type === "chunk")
      const withIt = files.filter((f) =>
        f.moduleIds.some((id) => REAL.test(id))
      )
      const first = new Set(
        files.filter((f) => f.isEntry).map((f) => f.fileName)
      )
      // A set also gives what is added while it is read.
      for (const name of first)
        for (const next of files.find((f) => f.fileName === name)?.imports ??
          [])
          first.add(next)
      if (withIt.length === 0 || withIt.some((f) => first.has(f.fileName)))
        this.error(
          "What calls a server function isn't a file of its own any more: update scripts/lib/server-calls-later.ts"
        )
    },
  }
}
