// DN-10: builds the service worker (src/sw.ts) into the client output as
// /sw.js, with the precache list of that same build injected. ADR 0002 says
// why this small plugin and not @serwist/vite: Start and Void build in
// several Vite environments, and that plugin's worker was written outside
// the client output or deleted by a later step.
import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { build, type Plugin } from "vite-plus"

/** What src/sw.ts reads its list from. The build swaps it for the array. */
export const PRECACHE_PLACEHOLDER = "self.__SW_MANIFEST"

export type PrecacheEntry = { url: string; revision: string | null }
type PublicFile = { path: string; content: string | Uint8Array }

// Public files that are not part of the app: the host reads _headers,
// crawlers read robots.txt, and the worker is never precached by itself.
const NOT_PRECACHED = new Set(["_headers", "robots.txt", "sw.js"])

/**
 * Hashed build files (`assets/…`) need no revision: a new build is a new
 * name. Public files keep their name, so they get a hash of their content.
 */
export function precacheEntries(
  bundleFiles: readonly string[],
  publicFiles: readonly PublicFile[]
): PrecacheEntry[] {
  const hashed = bundleFiles
    .filter((name) => name.startsWith("assets/"))
    .map((name) => ({ url: `/${name}`, revision: null }))
  const named = publicFiles
    .filter((file) => !NOT_PRECACHED.has(file.path))
    .map((file) => ({
      url: `/${file.path}`,
      revision: createHash("sha256")
        .update(file.content)
        .digest("hex")
        .slice(0, 16),
    }))
  return [...hashed, ...named]
}

/** Puts the list where the one placeholder is; anything else is a bug. */
export function injectPrecache(
  code: string,
  entries: readonly PrecacheEntry[]
): string {
  const parts = code.split(PRECACHE_PLACEHOLDER)
  if (parts.length !== 2)
    throw new Error(
      `service worker: expected the precache placeholder once, found it ${parts.length - 1} times`
    )
  return parts.join(JSON.stringify(entries))
}

function publicFiles(dir: string): PublicFile[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const full = join(entry.parentPath, entry.name)
      return {
        path: relative(dir, full).split("\\").join("/"),
        content: readFileSync(full),
      }
    })
}

/**
 * Client build only. A nested Vite build bundles the worker as one classic
 * script (no imports, so every browser can run it), then it is added to the
 * client output, where the host serves it as a static file.
 */
export function serviceWorker(options: {
  entry: string
  publicDir: string
}): Plugin {
  return {
    name: "driftnet:service-worker",
    apply: "build",
    applyToEnvironment: (environment) => environment.name === "client",
    async generateBundle(_output, bundle) {
      const result = await build({
        configFile: false,
        logLevel: "warn",
        // Library mode leaves process.env.NODE_ENV in the code, and a
        // worker has no `process`.
        define: { "process.env.NODE_ENV": JSON.stringify("production") },
        build: {
          write: false,
          minify: true,
          lib: {
            entry: options.entry,
            formats: ["iife"],
            name: "driftnetServiceWorker",
            fileName: () => "sw.js",
          },
        },
      })
      const outputs = Array.isArray(result) ? result : [result]
      const chunk = outputs
        .flatMap((o) => ("output" in o ? o.output : []))
        .find((file) => file.type === "chunk")
      if (!chunk) throw new Error("service worker: the build made no chunk")
      const entries = precacheEntries(
        Object.keys(bundle),
        publicFiles(options.publicDir)
      )
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: injectPrecache(chunk.code, entries),
      })
    },
  }
}
