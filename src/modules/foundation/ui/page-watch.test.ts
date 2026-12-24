import { expect, test, vi } from "vite-plus/test"
import { lookAgain, watchPage } from "./page-watch.ts"

// DN-21: Refresh, by hand, reaches what a page asked for itself. The rest:
// devices/account-page.test.ts and jobs/jobs-page.test.ts.
test("refresh asks each page that is open, and knows if it came", async () => {
  const host = Object.assign(new EventTarget(), {
    navigator: { onLine: true },
    location: { pathname: "/", search: "", replace: () => {} },
    document: Object.assign(new EventTarget(), {
      visibilityState: "hidden" as DocumentVisibilityState,
    }),
  })
  const look = vi.fn<() => Promise<boolean>>(async () => true)
  const stop = watchPage(host, { offline: () => {}, look })
  // Nobody sees it yet.
  expect(look).not.toHaveBeenCalled()
  expect(await lookAgain()).toBe(true)
  look.mockResolvedValueOnce(false)
  expect(await lookAgain()).toBe(false)
  stop()
  expect(await lookAgain()).toBe(true)
  expect(look).toHaveBeenCalledTimes(2)
})
