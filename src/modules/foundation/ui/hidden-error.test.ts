import { describe, expect, test, vi } from "vite-plus/test"
import { startInstance } from "#/start"
import { captureLogs } from "#test/support/logs.ts"
import { hiddenError } from "./hidden-error.ts"

// DN-14 T5: the router writes a failed loader's error into the page's HTML,
// text included, for the browser to pick up.
describe("hiddenError", () => {
  const secret = new TypeError("password=hunter2 at src/db.ts:12")

  test("nothing of the error goes into the page; the server keeps it", () => {
    const keep = vi.fn<(error: Error) => void>()
    const adapter = hiddenError(keep)
    expect(adapter.test(secret)).toBe(true)
    expect(adapter.test({ message: "just data" })).toBe(false)
    expect(adapter.toSerializable(secret)).toBeNull()
    expect(keep).toHaveBeenCalledExactlyOnceWith(secret)
  })

  test("the browser gets an error that says where to look", () => {
    const error = hiddenError(() => undefined).fromSerializable(null)
    expect(error).toBeInstanceOf(Error)
    expect(error.message).toBe("The server failed to load this page")
  })

  test("the app uses it, and keeps Start's guard against other sites", async () => {
    const { requestMiddleware, serializationAdapters } =
      await startInstance.getOptions()
    const [adapter] = serializationAdapters ?? []
    expect(adapter?.test(secret)).toBe(true)
    const logs = captureLogs()
    expect(adapter?.toSerializable(secret)).toBeNull()
    logs.expectLogged("foundation.page.failed", {
      level: "error",
      error: expect.objectContaining({ name: "TypeError" }),
    })
    // Start adds this guard by itself only while there is no src/start.ts.
    const [guard] = requestMiddleware ?? []
    const call = async (site: string, handlerType: string) => {
      const request = new Request("https://app.example.com/_serverFn/x", {
        method: "POST",
        headers: { "sec-fetch-site": site },
      })
      const run = guard?.options.server as unknown as (
        ctx: object
      ) => Promise<Response | string>
      const answer = await run({ request, handlerType, next: () => "through" })
      return typeof answer === "string" ? answer : answer.status
    }
    expect(await call("cross-site", "serverFn")).toBe(403)
    expect(await call("same-origin", "serverFn")).toBe("through")
    // A page opened from a link on another site.
    expect(await call("cross-site", "router")).toBe("through")
  })
})
