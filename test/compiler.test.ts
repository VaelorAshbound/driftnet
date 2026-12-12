// Every component and hook compiles with React Compiler, held to the dev
// server's rule (`panicThreshold: "all_errors"`, vite.config.ts). A bail-out
// there shows only as a page that never hydrates; here it names the file.
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { transformSync } from "oxc-transform-react"
import { describe, expect, test } from "vite-plus/test"

const compile = (filename: string, source: string) =>
  transformSync(filename, source, {
    lang: filename.endsWith(".tsx") ? "tsx" : "ts",
    reactCompiler: { panicThreshold: "all_errors" },
  })
    .errors.map((error) => error.message)
    .join("\n")

const modules = readdirSync("src", { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file) && !/\.(test|d)\.tsx?$/.test(file))
  .filter((file) => !file.endsWith("routeTree.gen.ts"))
  .map((file) => join("src", file))

describe("React Compiler", () => {
  test("refuses what it can't compile, so this test can catch it", () => {
    const source = `
      import { useRef } from "react"
      export function Probe() {
        const box = useRef<number | null>(null)
        function press() { box.current ??= 1 }
        return <button onClick={press} />
      }`
    expect(compile("probe.tsx", source)).toMatch(/Logical assignment/)
  })

  test("finds the app's modules", () => {
    expect(modules.length).toBeGreaterThan(0)
  })

  test.each(modules)("compiles %s", (file) => {
    expect(compile(file, readFileSync(file, "utf8"))).toBe("")
  })
})
