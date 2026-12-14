import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { expect, test } from "@playwright/test"

// DN-11: /prototypes/* is a dev-only surface for choosing the visual
// direction. In a production build the route answers 404 and none of its
// code, styles or sample content is in what gets deployed.
const PROTOTYPE_MARKERS = [
  "Shell prototype",
  "proto-picker",
  "v-harbor",
  "v-ledger",
  "v-tidepool",
  "Northfield Roofing",
  "Ironvale Fitness",
]

test("the prototype route is a 404 in the production build", async ({
  page,
}) => {
  const res = await page.goto("/prototypes/shell?v=2")
  expect(res?.status()).toBe(404)
  await expect(page.locator(".proto-picker")).toHaveCount(0)
  await expect(page.getByText("Northfield Roofing")).toHaveCount(0)
})

test("no built file holds the prototype", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]
    )
  const built = files("dist").filter((f) => /\.(m?js|css|html|json)$/.test(f))
  expect(built.length).toBeGreaterThan(0)
  const holding = built.filter((f) => {
    const code = readFileSync(f, "utf8")
    return PROTOTYPE_MARKERS.some((marker) => code.includes(marker))
  })
  expect(holding).toEqual([])
})
