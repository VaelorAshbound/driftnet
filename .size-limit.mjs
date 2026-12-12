// JS budget per route (CONSTRAINTS.md, "Performance"): the JavaScript a
// first visit to each page loads (the root's scripts plus every route on the
// way down), gzip, at most 160 kB. The route list comes from the TanStack
// Start manifest of the last `vp build`, so a new page is budgeted without
// editing this file. Run: pnpm exec size-limit (after vp build).
import { readdirSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const LIMIT = "160 kB"
const serverAssets = "dist/server/assets"
const manifestFile = readdirSync(serverAssets).find((f) =>
  f.startsWith("_tanstack-start-manifest")
)
if (!manifestFile) throw new Error("No route manifest: run vp build first.")

const { tsrStartManifest } = await import(
  pathToFileURL(join(serverAssets, manifestFile)).href
)
const { routes } = tsrStartManifest()

const parentOf = new Map()
for (const [id, route] of Object.entries(routes))
  for (const child of route.children ?? []) parentOf.set(child, id)

const filesFor = (id) => {
  const files = new Set()
  for (let at = id; at; at = parentOf.get(at))
    for (const asset of routes[at].preloads ?? [])
      if (asset.endsWith(".js")) files.add(join("dist/client", asset))
  return [...files]
}

const pages = Object.entries(routes)
  .filter(([, route]) => !route.children?.length)
  .map(([id]) => ({
    name: `route ${id}`,
    path: filesFor(id),
    limit: LIMIT,
    gzip: true,
  }))

if (pages.length === 0) throw new Error("The route manifest lists no pages.")
export default pages
