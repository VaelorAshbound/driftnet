// DN-10: builds the service worker (src/sw.ts) into the client output as
// /sw.js, with the precache list of that same build injected, and the
// emergency worker (src/sw-kill.ts) as /sw-kill.js. ADR 0002 says
// why this small plugin and not @serwist/vite: Start and Void build in
// several Vite environments, and that plugin's worker was written outside
// the client output or deleted by a later step.
import { createHash, randomBytes } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative } from "node:path"
import { build, type Plugin } from "vite-plus"

/** What src/sw.ts reads its list from. The build swaps it for the array. */
export const PRECACHE_PLACEHOLDER = "self.__SW_MANIFEST"
/** And its cache prefix: "driftnet-" and a new id each build. */
export const CACHE_ID_PLACEHOLDER = "self.__SW_CACHE_ID"

export type PrecacheEntry = { url: string; revision: string | null }
type PublicFile = { path: string; content: string | Uint8Array }

// The public files that are part of the app. An allowlist: the host
// doesn't serve _headers, _redirects or dotfiles, and one file in the list
// that it doesn't serve fails every install (review of PR #29). Of the icons
// only what a notification shows (src/sw-push.ts): the others are the phone's
// to fetch, at install, and were 410 kB of every update (DN-43).
const PRECACHED = new Set([
  "favicon.svg",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/monochrome-512.png",
])
const isPrecached = (path: string) => PRECACHED.has(path)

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
  const clash = publicFiles.find((file) => file.path.startsWith("assets/"))
  if (clash)
    throw new Error(
      `service worker: public/${clash.path} is under assets/, which is for hashed build files only (listed twice, and cached for a year)`
    )
  const named = publicFiles
    .filter((file) => isPrecached(file.path))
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
  return replaceOnce(code, PRECACHE_PLACEHOLDER, JSON.stringify(entries))
}

/** And the cache id, the same way. */
export function injectCacheId(code: string, cacheId: string): string {
  return replaceOnce(code, CACHE_ID_PLACEHOLDER, JSON.stringify(cacheId))
}

function replaceOnce(code: string, placeholder: string, value: string) {
  const parts = code.split(placeholder)
  if (parts.length !== 2)
    throw new Error(
      `service worker: expected the placeholder ${placeholder} once, found it ${parts.length - 1} times`
    )
  return parts.join(value)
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

/** Bundles one worker file as a single classic script (no imports, so
 * every browser can run it) with a nested Vite build. */
async function bundleWorker(entry: string): Promise<string> {
  const result = await build({
    configFile: false,
    // Nothing from .env belongs in a worker.
    envDir: false,
    logLevel: "warn",
    // Library mode leaves process.env.NODE_ENV in the code, and a
    // worker has no `process`.
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      write: false,
      minify: true,
      lib: {
        entry,
        formats: ["iife"],
        name: "driftnetServiceWorker",
        fileName: () => "worker.js",
      },
    },
  })
  const outputs = Array.isArray(result) ? result : [result]
  const chunk = outputs
    .flatMap((o) => ("output" in o ? o.output : []))
    .find((file) => file.type === "chunk")
  if (!chunk) throw new Error(`service worker: no chunk built from ${entry}`)
  return chunk.code
}

/**
 * Client build only. Adds /sw.js (the app's worker with this build's
 * precache list) and /sw-kill.js (the emergency worker, ADR 0002) to the
 * client output, where the host serves them as static files. With `kill`,
 * /sw.js is the emergency worker too: the deploy that removes a broken one.
 */
export function serviceWorker(options: {
  entry: string
  killEntry: string
  publicDir: string
  kill: boolean
}): Plugin {
  return {
    name: "driftnet:service-worker",
    apply: "build",
    applyToEnvironment: (environment) => environment.name === "client",
    async generateBundle(_output, bundle) {
      if (options.kill)
        this.warn(
          "EMERGENCY: /sw.js is the kill worker (DRIFTNET_SW_KILL=1, ADR 0002)"
        )
      const entries = precacheEntries(
        Object.keys(bundle),
        publicFiles(options.publicDir)
      )
      const killCode = await bundleWorker(options.killEntry)
      const swCode = options.kill
        ? killCode
        : injectCacheId(
            injectPrecache(await bundleWorker(options.entry), entries),
            // New every build, not a hash of the list: a server-only fix
            // leaves the list as it was (ADR 0002, "Security").
            `driftnet-${randomBytes(6).toString("hex")}`
          )
      this.emitFile({ type: "asset", fileName: "sw.js", source: swCode })
      this.emitFile({ type: "asset", fileName: "sw-kill.js", source: killCode })
    },
  }
}
