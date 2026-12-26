import { afterEach, expect, test, vi } from "vite-plus/test"
import { width } from "./use-wide.ts"

afterEach(() => vi.unstubAllGlobals())

test("turned on its side, a tablet has room beside the page", () => {
  const media = Object.assign(new EventTarget(), { matches: false })
  const matchMedia = vi.fn<(query: string) => typeof media>(() => media)
  vi.stubGlobal("window", { matchMedia })
  const heard = vi.fn<() => void>()
  const stop = width.subscribe(heard)
  expect(width.isWide()).toBe(false)
  media.matches = true
  media.dispatchEvent(new Event("change"))
  expect(heard).toHaveBeenCalledOnce()
  expect(width.isWide()).toBe(true)
  // Where app.css makes that room.
  expect(matchMedia).toHaveBeenCalledWith("(width >= 64rem)")
  stop()
  media.dispatchEvent(new Event("change"))
  expect(heard).toHaveBeenCalledOnce()
})
