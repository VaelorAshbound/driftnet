import { afterEach, expect, test, vi } from "vite-plus/test"
import { saveFile } from "./save-file.ts"

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

test("the text is saved under its name, and nothing of it stays", async () => {
  vi.useFakeTimers()
  const link = { click: vi.fn<() => void>() }
  vi.stubGlobal("document", { createElement: () => link })
  const made = vi.spyOn(URL, "createObjectURL")
  const gone = vi.spyOn(URL, "revokeObjectURL")
  saveFile("codes.txt", "one\ntwo\n")
  expect(link).toMatchObject({
    href: expect.stringMatching(/^blob:/) as string,
    download: "codes.txt",
  })
  expect(link.click).toHaveBeenCalledOnce()
  const [blob] = made.mock.lastCall ?? []
  expect(await (blob as Blob).text()).toBe("one\ntwo\n")
  expect(gone).not.toHaveBeenCalled()
  vi.advanceTimersByTime(60_000)
  expect(gone).toHaveBeenCalledOnce()
})
