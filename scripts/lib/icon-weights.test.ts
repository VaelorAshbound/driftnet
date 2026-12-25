import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, test } from "vite-plus/test"
import { PLACE_ICONS } from "#/components/shell/place-icon.tsx"
import { MORE, MORE_PAGES, TABS } from "#/components/shell/places.ts"
import {
  FILLED,
  iconWeights,
  keepUsedWeights,
  WEIGHTS,
} from "./icon-weights.ts"

// DN-14: every Phosphor icon ships six weights, about 1 kB gzipped each
// icon; the app draws two of them.
const DEFS = "node_modules/@phosphor-icons/react/dist/defs"
const house = readFileSync(join(DEFS, "House.es.js"), "utf8")
const weights = (code: string) =>
  [...code.matchAll(/^ {4}"([a-z]+)",$/gm)].map((match) => match[1])

describe("keepUsedWeights", () => {
  test("an icon keeps its regular and filled drawings, untouched", async () => {
    const code = keepUsedWeights(house)
    expect(weights(house)).toHaveLength(6)
    expect(weights(code)).toEqual(["fill", "regular"])
    const load = async (source: string) => {
      const file = source.replace(
        'import * as a from "react";',
        "const a = { Fragment: 0, createElement: (...all) => all };"
      )
      const module: { default: Map<string, unknown> } = await import(
        /* @vite-ignore */ `data:text/javascript,${encodeURIComponent(file)}`
      )
      return module.default
    }
    const [before, after] = [await load(house), await load(code)]
    expect([...after.keys()]).toEqual(["fill", "regular"])
    for (const weight of WEIGHTS) {
      expect(after.get(weight)).toBeTruthy()
      expect(after.get(weight)).toEqual(before.get(weight))
    }
  })

  test("another shape stops the build instead of losing an icon", () => {
    expect(() => keepUsedWeights("export default new Map([])")).toThrow(
      /Phosphor/
    )
    expect(() => keepUsedWeights(house.replace('"fill"', '"full"'))).toThrow(
      /Phosphor/
    )
  })
})

test("the plugin only touches Phosphor's drawings", () => {
  const { id } = iconWeights().transform.filter
  expect(id.test(`/app/${DEFS}/House.es.js`)).toBe(true)
  expect(id.test("/app/node_modules/@phosphor-icons/react/dist/lib/x.js")).toBe(
    false
  )
  expect(id.test("/app/src/components/shell/menu.tsx")).toBe(false)
})

test("only an icon of a place keeps its filled drawing", () => {
  const built = (name: string) => {
    const file = join(DEFS, `${name}.es.js`)
    const code = readFileSync(file, "utf8")
    return weights(iconWeights().transform.handler(code, `/app/${file}`).code)
  }
  expect(built("House")).toEqual(["fill", "regular"])
  expect(built("Fingerprint")).toEqual(["regular"])
  const icons = [...TABS, ...MORE_PAGES].map(({ to }) => PLACE_ICONS[to])
  const places = [...icons, MORE.Icon].map((Icon) =>
    (Icon.displayName ?? "").replace(/Icon$/, "")
  )
  expect(FILLED).toEqual(places.toSorted())
})

// An icon asked for a weight that was dropped would draw nothing.
test("the app asks for no other weight", () => {
  const known = ['"fill"', '"regular"', '{isActive ? "fill" : "regular"}']
  const asked = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx"))
    .flatMap((file) => [
      ...readFileSync(join("src", file), "utf8").matchAll(
        /\bweight=("[^"]*"|\{[^}]*\})/g
      ),
    ])
    .map((match) => match[1] ?? "")
  expect(asked.length).toBeGreaterThan(0)
  expect(asked.filter((weight) => !known.includes(weight))).toEqual([])
})
