// The wallpaper (tokens.md, Glass; DN-13 T5): a still image per theme,
// drawn by the page itself under everything, portrait or landscape to
// match the screen. Only the one in use is downloaded.
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, page } from "vite-plus/test/browser"
import { inTheme } from "../../test/browser/harness"

const layer = () => getComputedStyle(document.body, "::before")
const image = () => layer().backgroundImage

afterEach(async () => {
  await page.viewport(400, 869)
  await commands.emulateMedia({ colorScheme: null })
  await inTheme("light")
})

describe("the wallpaper", () => {
  test("is a fixed layer under everything, covering the screen", () => {
    const style = layer()
    expect(style.content).toBe('""')
    expect(style.position).toBe("fixed")
    expect([style.top, style.right, style.bottom, style.left]).toEqual([
      "0px",
      "0px",
      "0px",
      "0px",
    ])
    expect(style.zIndex).toBe("-1")
    expect(style.pointerEvents).toBe("none")
    expect(style.backgroundSize).toBe("cover")
    expect(style.backgroundPosition).toBe("50% 50%")
    expect(style.backgroundRepeat).toBe("no-repeat")
    // Until the image arrives, and if it never does.
    expect(style.backgroundColor).toBe("rgb(235, 227, 243)")
  })

  test.each([
    { theme: "light", file: "day-portrait" },
    { theme: "dark", file: "night-portrait" },
  ] as const)("$theme theme on a phone: $file", async ({ theme, file }) => {
    await inTheme(theme)
    expect(image()).toMatch(new RegExp(`/${file}[^/]*\\.webp`))
  })

  test.each([
    { theme: "light", file: "day-landscape" },
    { theme: "dark", file: "night-landscape" },
  ] as const)(
    "$theme theme on a wide screen: $file",
    async ({ theme, file }) => {
      await page.viewport(1280, 800)
      await inTheme(theme)
      expect(image()).toMatch(new RegExp(`/${file}[^/]*\\.webp`))
    }
  )

  test.each([
    { scheme: "light", file: "day-portrait" },
    { scheme: "dark", file: "night-portrait" },
  ] as const)(
    "no chosen theme follows the system: $scheme",
    async ({ scheme, file }) => {
      document.documentElement.classList.remove("light", "dark")
      await commands.emulateMedia({ colorScheme: scheme })
      expect(image()).toMatch(new RegExp(`/${file}[^/]*\\.webp`))
    }
  )

  test("a chosen day wins over a night system", async () => {
    await commands.emulateMedia({ colorScheme: "dark" })
    await inTheme("light")
    expect(image()).toMatch(/\/day-portrait[^/]*\.webp/)
  })

  test("the image in use loads", async () => {
    const url = /url\("(.+)"\)/.exec(image())?.[1]
    expect(url).toBeDefined()
    const response = await fetch(url ?? "")
    expect(response.ok).toBe(true)
    const bitmap = await createImageBitmap(await response.blob())
    expect([bitmap.width, bitmap.height]).toEqual([1290, 2796])
  })
})
