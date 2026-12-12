// Reads CAPABILITY-MAP.md for .dependency-cruiser.cjs and its tests. A
// separate file: dependency-cruiser clones its config into worker threads,
// and functions in the config can't be cloned.

/** Module id → direct dependencies, from the map's table rows. */
function readModuleMap(text) {
  const map = new Map()
  for (const line of text.split("\n")) {
    const m =
      /^\|\s*\d+\s*\|\s*`([a-z0-9-]+)`\s*\|.*\|\s*([^|]*?)\s*\|\s*$/.exec(line)
    if (!m) continue
    const deps = [...m[2].matchAll(/[a-z0-9]+(?:-[a-z0-9]+)*/g)]
      .map((d) => d[0])
      .filter((d) => d !== "")
    map.set(m[1], deps)
  }
  return map
}

/** Every module reachable from `id` through "depends on" (not `id` itself). */
function allowedFrom(map, id) {
  const seen = new Set()
  const walk = (m) => {
    for (const d of map.get(m) ?? []) {
      if (!seen.has(d)) {
        seen.add(d)
        walk(d)
      }
    }
  }
  walk(id)
  return seen
}

module.exports = { readModuleMap, allowedFrom }
