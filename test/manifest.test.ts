import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { describe, expect, test } from "vite-plus/test"
import { ICONS, drawingHash, iconSvg } from "../scripts/lib/icons"
import { THEME_COLOR } from "../src/lib/brand"

// DN-10: the installed app (SPEC-foundation §2). public/manifest.webmanifest
// is static; its icons are rendered from scripts/lib/icons.ts by
// `node scripts/make-icons.ts`.
const manifest = JSON.parse(
  readFileSync("public/manifest.webmanifest", "utf8")
) as Record<string, unknown> & {
  icons: { src: string; sizes: string; type: string; purpose: string }[]
}

const pngSize = (path: string) => {
  const bytes = readFileSync(path)
  expect(bytes.subarray(1, 4).toString()).toBe("PNG")
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`
}

describe("public/manifest.webmanifest", () => {
  test("opens standalone at the app's root, under its own id", () => {
    const { icons: _icons, ...rest } = manifest
    expect(rest).toEqual({
      id: "/",
      name: "Driftnet",
      short_name: "Driftnet",
      description: "Private lead engine.",
      lang: "en",
      dir: "ltr",
      start_url: "/",
      scope: "/",
      display: "standalone",
      theme_color: THEME_COLOR.dark,
      background_color: THEME_COLOR.dark,
    })
  })

  test("lists every icon, each a PNG of its stated size", () => {
    expect(manifest.icons).toEqual(
      ICONS.map((icon) => ({
        src: `/icons/${icon.file}`,
        sizes: `${icon.size}x${icon.size}`,
        type: "image/png",
        purpose: icon.purpose,
      }))
    )
    const sizes = manifest.icons.map((i) => [i.src, pngSize(`public${i.src}`)])
    expect(sizes).toEqual(manifest.icons.map((i) => [i.src, i.sizes]))
  })

  test("has what Android needs: 192 and 512, maskable, monochrome", () => {
    const listed = ICONS.map((i) => `${i.purpose} ${i.size}`)
    expect(listed).toEqual(
      expect.arrayContaining([
        "any 192",
        "any 512",
        "maskable 192",
        "maskable 512",
        "monochrome 512",
      ])
    )
  })
})

describe("scripts/lib/icons.ts", () => {
  test("the favicon is the same drawing as the app icon", () => {
    expect(readFileSync("public/favicon.svg", "utf8")).toBe(
      `${iconSvg("any")}\n`
    )
  })

  test("the PNGs were rendered from today's drawing (pnpm icons)", () => {
    // A changed drawing, or a PNG replaced by hand, without `pnpm icons`
    // fails here. (The safe zones are checked on the served PNGs, in
    // e2e/install.spec.ts.)
    const sha256 = (bytes: Buffer) =>
      createHash("sha256").update(bytes).digest("hex")
    const lock = JSON.parse(
      readFileSync("scripts/lib/icons.lock.json", "utf8")
    ) as unknown
    expect(lock).toEqual(
      Object.fromEntries(
        ICONS.map((icon) => [
          icon.file,
          {
            drawing: drawingHash(icon),
            png: sha256(readFileSync(`public/icons/${icon.file}`)),
          },
        ])
      )
    )
  })

  test("monochrome is the mark alone: no background, one opaque color", () => {
    const svg = iconSvg("monochrome")
    expect(svg).not.toContain("<rect")
    expect(new Set(svg.match(/#[0-9a-f]{6}/g))).toEqual(new Set(["#ffffff"]))
  })
})
