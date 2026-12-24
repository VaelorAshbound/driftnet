import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  notFound,
  redirect,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router"
import {
  createRequestHandler,
  renderRouterToStream,
} from "@tanstack/react-router/ssr/server"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { guardConsole } from "./console-guard.ts"
import { log, withLogContext } from "./log.ts"
import { handleWithRequestContext } from "./request-id.ts"

// DN-39: what a library prints by itself becomes a line of ours.
let release = () => {}
afterEach(() => release())
const guarded = () => {
  const logs = captureLogs()
  release = guardConsole()
  return logs
}
const inRequest = <T,>(requestId: string, fn: () => T) =>
  withLogContext({ requestId }, fn)

describe("what a library prints", () => {
  test("is one line of ours, redacted, with the request's id", () => {
    const logs = guarded()
    const error = new Error("no row for jane@example.com, password=hunter2")
    inRequest("id-1", () => console.error("Serialization error:", error))
    expect(logs.lines).toHaveLength(1)
    const line = logs.expectLogged("foundation.library.reported", {
      level: "error",
      requestId: "id-1",
      text: "Serialization error:",
    })
    expect(line["error"]).toMatchObject({
      name: "Error",
      message: "no row for [email], password=[secret]",
    })
  })

  test("keeps its level, and drops what it can't vouch for", () => {
    const logs = guarded()
    console.warn("Blocked", { to: "/x", secret: "hunter2" })
    logs.expectLogged("foundation.library.reported", {
      level: "warn",
      text: "Blocked",
    })
    expect(JSON.stringify(logs.lines)).not.toContain("hunter2")
    console.log({ just: "data" })
    logs.expectLogged("foundation.library.reported", {
      level: "info",
      text: "",
    })
  })

  test("isn't said again when we logged that error in this request", () => {
    const logs = guarded()
    const error = new Error("boom")
    inRequest("id-1", () => {
      log.error("foundation.page.failed", { error })
      console.error(error)
    })
    expect(logs.lines).toHaveLength(1)
    // The same object in the next request is news.
    inRequest("id-2", () => console.error(error))
    expect(logs.lines).toHaveLength(2)
  })

  test("only the router's own words mean that a page is gone", () => {
    const logs = guarded()
    console.error("Error in head", new Error("boom"))
    logs.expectLogged("foundation.library.reported", { text: "Error in head" })
  })

  test("its words end at the first quote", () => {
    const logs = guarded()
    console.error('Unexpected "Jane Smith"')
    logs.expectLogged("foundation.library.reported", { text: "Unexpected" })
  })

  test("console.info too, and debug lines are off as ours are", () => {
    const logs = guarded()
    console.info("ready")
    console.debug("details")
    expect(logs.lines).toHaveLength(1)
    logs.expectLogged("foundation.library.reported", { level: "info" })
  })

  test("afterwards the console is the console again", () => {
    const { error, info } = console
    guardConsole()()
    expect(console.error).toBe(error)
    expect(console.info).toBe(info)
  })

  test("our own lines pass as they are", () => {
    const logs = guarded()
    log.info("foundation.test.ran", { count: 1 })
    expect(logs.lines).toHaveLength(1)
    logs.expectLogged("foundation.test.ran", { count: 1 })
  })
})

/** Stands for a library's code, which may throw anything. */
function* library(): Generator<never, void> {}

// The router's own server render, so an update that prints it differently
// fails here.
async function serve(options: { head?: () => never; crash?: () => never }) {
  const root = createRootRoute({ component: Outlet })
  const page = createRoute({
    getParentRoute: () => root,
    path: "/",
    ...(options.head ? { head: options.head } : {}),
    component: () => {
      options.crash?.()
      return <p>drawn</p>
    },
  })
  const answer = createRequestHandler({
    request: new Request("https://app.example.com/"),
    createRouter: () =>
      createRouter({
        routeTree: root.addChildren([page]),
        history: createMemoryHistory(),
      }),
  })(({ request, router, responseHeaders }) =>
    renderRouterToStream({
      request,
      router,
      responseHeaders,
      children: <RouterProvider router={router} />,
    })
  )
  return answer
}

describe("a page on the server", () => {
  test("that crashes while it is drawn has failed", async () => {
    const logs = guarded()
    const answer = await handleWithRequestContext(
      new Request("https://app.example.com/"),
      () =>
        serve({
          crash: () => {
            throw new Error("drew token=abc")
          },
        })
    )
    // Its HTML still goes out: the browser draws the page itself.
    expect(answer.status).toBe(500)
    expect(await answer.text()).toContain("<script")
    const requestId = answer.headers.get("x-request-id")
    const line = logs.expectLogged("foundation.page.failed", {
      level: "error",
      requestId,
    })
    logs.expectLogged("foundation.request.completed", {
      level: "error",
      requestId,
      status: 500,
    })
    expect(line["error"]).toMatchObject({ message: "drew token=[secret]" })
  })

  const crashWith = (crash: () => never) =>
    handleWithRequestContext(
      new Request("https://app.example.com/"),
      async () => {
        const answer = await serve({ crash })
        answer.headers.set("content-security-policy", "script-src 'nonce-a'")
        answer.headers.append("set-cookie", "a=1")
        answer.headers.append("set-cookie", "b=2")
        return answer
      }
    )

  test("and the request goes on when an error can't be read", async () => {
    const logs = guarded()
    const answer = await handleWithRequestContext(
      new Request("https://app.example.com/api/x"),
      () => {
        throw new Error("boom", { cause: Object.create(null) })
      }
    )
    expect(answer.status).toBe(500)
    expect(answer.headers.get("x-request-id")).toBeTruthy()
    logs.expectLogged("foundation.request.failed")
  })

  test("keeps its headers when it crashes: the browser goes on with it", async () => {
    guarded()
    const answer = await crashWith(() => {
      throw new Error("boom")
    })
    expect(answer.status).toBe(500)
    expect(answer.headers.get("content-security-policy")).toContain("nonce-a")
    expect(answer.headers.getSetCookie()).toEqual(["a=1", "b=2"])
  })

  test("has failed too when its error was logged on the way", async () => {
    const logs = guarded()
    const answer = await crashWith(() => {
      const error = new Error("no database")
      log.warn("foundation.db.failed", { error })
      throw error
    })
    expect(answer.status).toBe(500)
    logs.expectLogged("foundation.page.failed")
  })

  test("has failed whatever it threw", async () => {
    const logs = guarded()
    const answer = await crashWith(() => {
      // As a library can: a generator throws whatever it is given.
      return library().throw(Object.create(null)) as never
    })
    expect(answer.status).toBe(500)
    logs.expectLogged("foundation.page.failed")
  })

  test.each([
    ["isn't there", notFound()],
    ["sends you elsewhere", redirect({ to: "/" })],
  ])("that %s hasn't failed", async (_, thrown) => {
    const logs = guarded()
    const answer = await crashWith(() => {
      return library().throw(thrown) as never
    })
    expect(answer.status).not.toBe(500)
    expect(logs.lines.map(({ event }) => event)).not.toContain(
      "foundation.page.failed"
    )
  })

  test("whose head() fails is still drawn, and it is logged", async () => {
    const logs = guarded()
    const head = () => {
      throw new Error("no title")
    }
    const answer = await inRequest("id-1", () => serve({ head }))
    expect(await answer.text()).toContain("drawn")
    logs.expectLogged("foundation.library.reported", {
      requestId: "id-1",
      error: expect.objectContaining({ message: "no title" }),
    })
  })
})
