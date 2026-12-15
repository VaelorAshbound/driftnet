import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { expect, test } from "@playwright/test"

// DN-11: /prototypes/* is a dev-only surface for choosing the visual
// direction. In a production build the route answers 404 and none of its
// code, styles or sample content is in what gets deployed.
const PROTOTYPE_MARKERS = [
  "Shell prototype",
  "proto-picker",
  "wall-type-",
  "B Focus",
  "Hanken Grotesk",
  "Northfield Roofing",
  "Ironvale Fitness",
  // DN-12's frame prototype.
  "Frame prototype",
  "f-frame",
  "0193c4e2-5b1a-7f3d",
  // DN-12's sign-in prototype.
  "Sign-in prototype",
  "si-card",
  "Prototype stand-in for Cloudflare Turnstile",
  // DN-12's account prototype (Settings, Sign-in and devices, Notifications).
  "Account prototype",
  "a-offer-set",
  "driftnet-backup-codes.txt",
  // DN-12's engine prototype (Jobs and Costs).
  "Engine prototype",
  "e-meter-fill",
  "Himalayas didn",
]
// An imported asset is copied into the build even when the code that imports
// it is dropped, and the service worker precaches whatever is in /assets/.
// So nothing the prototype folder holds besides its code may be built (the
// copy is named "<name>-<hash>.<ext>").
const PROTOTYPE_DIR = "src/routes/prototypes/-shell"
const PROTOTYPE_CODE = /\.(ts|tsx|css|txt)$/

for (const path of [
  "/prototypes/shell?v=2",
  "/prototypes/frame?v=2",
  "/prototypes/sign-in?v=2",
  "/prototypes/account?v=2",
  "/prototypes/engine?v=2",
]) {
  test(`${path} is a 404 in the production build`, async ({ page }) => {
    const res = await page.goto(path)
    expect(res?.status()).toBe(404)
    await expect(page.locator(".proto-picker")).toHaveCount(0)
    await expect(page.getByText("Northfield Roofing")).toHaveCount(0)
  })
}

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

test("no built file is one of the prototype's assets", () => {
  const names = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? names(join(dir, e.name)) : [e.name]
    )
  const assets = names(PROTOTYPE_DIR)
    .filter((name) => !PROTOTYPE_CODE.test(name))
    .map((name) => {
      const dot = name.lastIndexOf(".")
      return { stem: name.slice(0, dot), ext: name.slice(dot) }
    })
  const built = names("dist")
  expect(built.length).toBeGreaterThan(0)
  expect(
    built.filter((name) =>
      assets.some(
        (asset) => name.startsWith(asset.stem) && name.endsWith(asset.ext)
      )
    )
  ).toEqual([])
})
