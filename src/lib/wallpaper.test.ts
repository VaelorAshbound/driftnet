import { describe, expect, test } from "vite-plus/test"
import { type WallpaperHost, wallpaperDecoded, wallpaperUrl } from "./wallpaper"

// DN-13 T5 review: the theme crossfade waits (a little) for the other
// theme's wallpaper to decode, so it doesn't end on a flat colour.
function fakeHost(backgroundImage: string, decode: () => Promise<void>) {
  const made: string[] = []
  const timers: number[] = []
  let fire = () => {}
  const host: WallpaperHost = {
    document: { body: {} as Element },
    getComputedStyle: (_el, pseudo) => {
      if (pseudo !== "::before") throw new Error(pseudo)
      return { backgroundImage }
    },
    // As in a browser: decode() before src is set rejects at once.
    Image: class {
      #src = ""
      set src(url: string) {
        this.#src = url
        made.push(url)
      }
      decode() {
        return this.#src ? decode() : Promise.reject(new Error("no src"))
      }
    },
    setTimeout: (handler, ms) => {
      timers.push(ms)
      fire = handler
      return 0
    },
  }
  return { host, made, timers, fire: () => fire() }
}

const URL = 'url("/assets/night-portrait-BkDJI9hS.webp")'

describe("wallpaperUrl", () => {
  test("reads the image body::before draws", () => {
    expect(wallpaperUrl(fakeHost(URL, () => Promise.resolve()).host)).toBe(
      "/assets/night-portrait-BkDJI9hS.webp"
    )
  })

  test("none when there is no image", () => {
    expect(
      wallpaperUrl(fakeHost("none", () => Promise.resolve()).host)
    ).toBeUndefined()
  })
})

describe("wallpaperDecoded", () => {
  test("settles once the image is decoded", async () => {
    let decoded = () => {}
    const f = fakeHost(URL, () => new Promise<void>((done) => (decoded = done)))
    let settled = false
    const waiting = wallpaperDecoded(f.host).then(() => (settled = true))
    // Every pending promise runs before a real timer fires.
    await new Promise((done) => setTimeout(done, 0))
    expect(settled).toBe(false)
    decoded()
    await waiting
    expect(f.made).toEqual(["/assets/night-portrait-BkDJI9hS.webp"])
    expect(f.timers).toEqual([150])
  })

  test("gives up after 150 ms by default, or the time given", async () => {
    const f = fakeHost(URL, () => new Promise(() => {}))
    const waiting = wallpaperDecoded(f.host, 90)
    expect(f.timers).toEqual([90])
    f.fire()
    await expect(waiting).resolves.toBeUndefined()
  })

  test("a failed decode is not an error: the colour shows instead", async () => {
    const f = fakeHost(URL, () => Promise.reject(new Error("EncodingError")))
    await expect(wallpaperDecoded(f.host)).resolves.toBeUndefined()
  })

  test("no image: nothing to wait for", async () => {
    const f = fakeHost("none", () => Promise.resolve())
    await wallpaperDecoded(f.host)
    expect([f.made, f.timers]).toEqual([[], []])
  })
})
