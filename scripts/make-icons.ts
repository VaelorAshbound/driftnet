// DN-10: writes public/favicon.svg, renders the manifest's PNG icons from
// scripts/lib/icons.ts with Playwright's Chromium (already a dev tool here)
// and records both in scripts/lib/icons.lock.json, which
// test/manifest.test.ts checks. Run after changing the drawing: pnpm icons
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "@playwright/test"
import { ICONS, drawingHash, iconSvg } from "./lib/icons.ts"

const root = join(import.meta.dirname, "..")
const iconsDir = join(root, "public", "icons")

writeFileSync(join(root, "public", "favicon.svg"), `${iconSvg("any")}\n`)
mkdirSync(iconsDir, { recursive: true })

const lock: Record<string, { drawing: string; png: string }> = {}
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  for (const icon of ICONS) {
    const { file, size, purpose } = icon
    await page.setViewportSize({ width: size, height: size })
    const svg = iconSvg(purpose).replace(
      "<svg ",
      `<svg width="${size}" height="${size}" style="display:block" `
    )
    await page.setContent(`<!doctype html><body style="margin:0">${svg}</body>`)
    const path = join(iconsDir, file)
    await page.screenshot({ path, omitBackground: true })
    lock[file] = {
      drawing: drawingHash(icon),
      png: createHash("sha256").update(readFileSync(path)).digest("hex"),
    }
    console.log(`public/icons/${file} ${size}x${size} ${purpose}`)
  }
} finally {
  await browser.close()
}
writeFileSync(
  join(root, "scripts", "lib", "icons.lock.json"),
  `${JSON.stringify(lock, null, 2)}\n`
)
