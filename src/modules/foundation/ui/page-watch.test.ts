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

// An update may have taken its file away. Then nothing is said, but the next
// one to find out tries again.
test("the words for signed out didn't come: tried again, and said", async () => {
  vi.resetModules()
  const saySignedOut = vi.fn<() => void>()
  const saySignedIn = vi.fn<() => void>()
  const load = vi.fn<() => object>(() => ({ saySignedOut, saySignedIn }))
  load.mockImplementationOnce(() => {
    throw new TypeError("Failed to fetch dynamically imported module")
  })
  vi.doMock("./signed-out", load)
  const { leaveSignedOut, saysSignedOut, staysFor, stillSignedIn } =
    await import("./page-watch.ts")
  staysFor(() => true)
  expect(leaveSignedOut(undefined)).toBe(false)
  await expect.poll(saysSignedOut).toBe(false)
  expect(saySignedOut).not.toHaveBeenCalled()
  vi.resetModules()
  expect(leaveSignedOut(undefined)).toBe(false)
  await expect.poll(() => saySignedOut.mock.calls).toHaveLength(1)
  expect(saysSignedOut()).toBe(true)
  stillSignedIn()
  expect(saysSignedOut()).toBe(false)
  await expect.poll(() => saySignedIn.mock.calls).toHaveLength(1)
  vi.doUnmock("./signed-out")
})
