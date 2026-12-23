import { describe, expect, test, vi } from "vite-plus/test"
import { startInstance } from "#/start"
import { withLogContext } from "#/modules/foundation"
import { captureLogs } from "#test/support/logs.ts"
import { hiddenError, ServerError } from "./hidden-error.ts"

// DN-14 T5: the router writes a failed loader's error into the page's HTML,
// text included, for the browser to pick up.
describe("hiddenError", () => {
  const secret = new Error("password=hunter2 at src/db.ts:12")

  test("the page gets the id of the server's log line, and nothing else", () => {
    const logError = vi.fn<(error: Error) => string>(() => "id-1")
    const adapter = hiddenError(logError)
    expect(adapter.test(secret)).toBe(true)
    expect(adapter.test(new TypeError("a kind of Error"))).toBe(true)
    expect(adapter.test({ message: "just data" })).toBe(false)
    expect(adapter.toSerializable(secret)).toBe("id-1")
    expect(logError).toHaveBeenCalledExactlyOnceWith(secret)
  })

  test("the browser's error says where it failed, and carries the id", () => {
    const error = hiddenError(() => undefined).fromSerializable("id-1")
    expect(error).toBeInstanceOf(ServerError)
    expect(error).toMatchObject({
      message: "The server failed to load this page",
      requestId: "id-1",
    })
  })

  test("the app uses it, and keeps Start's guard against other sites", async () => {
    const { requestMiddleware, serializationAdapters } =
      await startInstance.getOptions()
    const [adapter] = serializationAdapters ?? []
    expect(adapter?.test(secret)).toBe(true)
    const logs = captureLogs()
    const sent = withLogContext({ requestId: "id-1" }, () =>
      adapter?.toSerializable(secret)
    )
    expect(sent).toBe("id-1")
    expect(adapter?.toSerializable(secret)).toBeNull()
    logs.expectLogged("foundation.page.failed", {
      level: "error",
      requestId: "id-1",
      error: expect.objectContaining({ name: "Error" }),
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
