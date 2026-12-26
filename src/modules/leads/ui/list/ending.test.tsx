import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { Ending, whenNear } from "./ending.tsx"
import { leadsPage, type LeadsState } from "./leads-page.ts"

// DN-69: what stands at the end of the list, and when the next page comes.
afterEach(() => vi.unstubAllGlobals())

describe("the end of the list", () => {
  test.each<[string, Partial<LeadsState>]>([
    ["Getting more", { nextCursor: "a" }],
    ["Older ones need a connection.", { nextCursor: "a", offline: true }],
    ["Older ones didn’t load.", { nextCursor: "a", more: "failed" }],
    ["There are more. Type more of the name.", { hasRest: true, words: "l" }],
    ["That’s all 3<", {}],
    ["That’s all<", { words: "l" }],
    ["That’s all<", { sourceId: "sources-places.map" }],
  ])("“%s”", (says, next) => {
    const page = leadsPage()
    const state = { ...page.state(), ...next }
    const html = renderToString(<Ending page={page} state={state} count={3} />)
    expect(html.replaceAll("<!-- -->", "")).toContain(says)
  })

  test("coming near asks for the next page", async () => {
    const observer = {
      observe: vi.fn<(end: Element) => void>(),
      disconnect: vi.fn<() => void>(),
    }
    let seen: (entries: object[]) => void = () => {}
    vi.stubGlobal("IntersectionObserver", function (call: typeof seen) {
      seen = call
      return observer
    })
    const showMore = vi.fn<() => void>()
    const end = {} as Element
    const stop = whenNear(end, showMore)
    expect(observer.observe).toHaveBeenCalledWith(end)
    seen([{ isIntersecting: false }])
    expect(showMore).not.toHaveBeenCalled()
    seen([{ isIntersecting: true }])
    expect(showMore).toHaveBeenCalledOnce()
    // A busy browser tells two of them at once: the last one is how it is.
    seen([{ isIntersecting: false }, { isIntersecting: true }])
    expect(showMore).toHaveBeenCalledTimes(2)
    seen([{ isIntersecting: true }, { isIntersecting: false }])
    expect(showMore).toHaveBeenCalledTimes(2)
    stop()
    expect(observer.disconnect).toHaveBeenCalledOnce()
  })
})
