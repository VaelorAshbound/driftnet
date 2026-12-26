import { globSync, readFileSync } from "node:fs"
import { expect, test } from "vite-plus/test"
import { BUNDLED } from "./bundled.ts"

const PATH =
  /"((?:void\/(?:db|schema-pg)|drizzle-orm|better-auth|@better-auth|zod)(?:\/[^"]+)?)"/g

// DN-99: two copies of a package in one test, and it checks something that
// never runs in the app.
test("every path we import of a bundled package is in the bundle, and no other", () => {
  const files = globSync("{src,test,scripts,crons}/**/*.{ts,tsx}").filter(
    (file) => !file.startsWith("scripts/lib/bundled")
  )
  const imports = files.flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => /\bfrom "|\bimport\(?"/.test(line))
      .flatMap((line) => [...line.matchAll(PATH)].map(([, path]) => path))
  )
  expect(new Set(imports)).toEqual(new Set(BUNDLED))
})
