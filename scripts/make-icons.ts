// DN-10: writes public/favicon.svg and renders the manifest's PNG icons from
// scripts/lib/icons.ts with Playwright's Chromium (already a dev tool here).
// Run after changing the drawing: node scripts/make-icons.ts
import { mkdirSync, writeFileSync } from "node:fs"
import { chromium } from "@playwright/test"
import { ICONS, iconSvg } from "./lib/icons.ts"

writeFileSync("public/favicon.svg", `${iconSvg("any")}\n`)
mkdirSync("public/icons", { recursive: true })

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  for (const { file, size, purpose } of ICONS) {
    await page.setViewportSize({ width: size, height: size })
    const svg = iconSvg(purpose).replace(
      "<svg ",
      `<svg width="${size}" height="${size}" `
    )
    await page.setContent(`<!doctype html><body style="margin:0">${svg}</body>`)
    await page.screenshot({
      path: `public/icons/${file}`,
      omitBackground: true,
    })
    console.log(`public/icons/${file} ${size}x${size} ${purpose}`)
  }
} finally {
  await browser.close()
}
