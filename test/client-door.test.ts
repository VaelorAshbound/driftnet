import { oc } from "@orpc/contract"
import { implement } from "@orpc/server"
import {
  afterEach,
  beforeEach,
  expect,
  expectTypeOf,
  test,
  vi,
} from "vite-plus/test"
import { z } from "zod"
import type { KeptMessage } from "#/lib/kept.ts"
import {
  handleWithRequestContext,
  ownerOnly,
  type RpcContext,
  sharedError,
} from "#/modules/foundation"
import type { apiOf } from "#/modules/foundation/client.ts"
import { API_ERRORS } from "#/modules/foundation/contract.ts"
import { createApi } from "#/server/api.ts"
import { newId } from "#/lib/ids.ts"
import { noJobs, noMail } from "#test/support/context.ts"
import { captureLogs } from "#test/support/logs.ts"

// DN-64: the screens of another module, with a made-up contract, come in through
// foundation's third door. Its calls go to our real API; the network and the
// service worker are made up.
const base = oc.errors(API_ERRORS)
const contract = {
  plant: {
    list: base.output(z.array(z.string())),
    water: base.input(z.object({ plant: z.string() })).output(z.number()),
  },
}
const owner = implement(contract).$context<RpcContext>().use(ownerOnly)
const garden = {
  plant: {
    list: owner.plant.list.handler(() => ["fern"]),
    water: owner.plant.water.handler(({ input }) => {
      if (input.plant !== "fern") throw sharedError("NOT_FOUND")
      return 1
    }),
  },
}
const server = createApi({
  db: undefined as never,
  pingDatabase: async () => undefined,
  askAuth: async () => Response.json({}),
  readSession: async () => ({
    cookies: [],
    session: {
      ownerId: newId(),
      sessionId: newId(),
      method: "passkey",
      expiresAt: new Date(Date.now() + 60_000),
    },
  }),
  mailer: noMail,
  hashKey: () => undefined,
  jobs: noJobs,
  router: { radar: garden },
})
const allow = { limit: async () => ({ success: true }) }

let isOnline = true
const told: KeptMessage[] = []
beforeEach(() => {
  isOnline = true
  told.length = 0
  vi.resetModules()
  const worker = {
    postMessage(message: KeptMessage, [port]: MessagePort[] = []) {
      told.push(message)
      port?.postMessage(null)
    },
  }
  const serviceWorker = Object.assign(new EventTarget(), {
    ready: Promise.resolve({ active: worker }),
  })
  const location = { origin: "https://app.example.test", pathname: "/garden" }
  const page = { location, navigator: { onLine: true, serviceWorker } }
  vi.stubGlobal("navigator", page.navigator)
  vi.stubGlobal("window", Object.assign(new EventTarget(), page))
  vi.stubGlobal("fetch", async (of: RequestInfo | URL, init?: RequestInit) => {
    if (!isOnline) throw new TypeError("Failed to fetch")
    const request = new Request(
      of instanceof Request ? of : new URL(of, location.origin),
      init
    )
    return handleWithRequestContext(request, async (asked) =>
      server.fetch(asked, { CLIENT_ERRORS_LIMITER: allow } as never)
    )
  })
})
afterEach(() => vi.unstubAllGlobals())

async function openGarden() {
  const { apiOf, connection } = await import("#/modules/foundation/client.ts")
  const callGarden = apiOf<typeof contract>("radar", ["plant/list"])
  return {
    connection,
    list: () => callGarden((api) => api.plant.list()),
    water: (plant: string) => callGarden((api) => api.plant.water({ plant })),
  }
}

test("it calls its own procedures, and the log has their names", async () => {
  const { list, water } = await openGarden()
  const logs = captureLogs()
  expect(await list()).toEqual({ kind: "done", value: ["fern"] })
  logs.expectLogged("foundation.rpc.completed", {
    procedure: "radar.plant.list",
    requestId: expect.any(String),
  })
  expect(await water("rose")).toEqual({ kind: "missing" })
  logs.expectLogged("foundation.rpc.failed", {
    procedure: "radar.plant.water",
    code: "NOT_FOUND",
    requestId: expect.any(String),
  })
})

test("without a connection it shows the last answer, until something was changed", async () => {
  captureLogs()
  const { list, water, connection } = await openGarden()
  await list()
  isOnline = false
  expect(await list()).toEqual({ kind: "done", value: ["fern"] })
  expect(connection.asOf()).toEqual(expect.any(Number))
  isOnline = true
  await water("fern")
  await vi.waitFor(() =>
    expect(told).toContainEqual({ type: "DROP_ANSWERS", group: "radar" })
  )
  isOnline = false
  expect(await list()).toEqual({ kind: "failed" })
})

test("only its own calls can be named, and foundation's list is not to be had", () => {
  type Args = Parameters<typeof apiOf<typeof contract>>
  expectTypeOf<"plant/list" | "plant/water">().toEqualTypeOf<
    Args[1] extends Iterable<infer Name> ? Name : never
  >()
  expectTypeOf<"leads">().toExtend<Args[0]>()
  expectTypeOf<"foundation">().not.toExtend<Args[0]>()
  expectTypeOf<"jobs">().not.toExtend<Args[0]>()
})

test("what didn't load is in the log too", async () => {
  const logs = captureLogs()
  const { errorReporter, toReport } =
    await import("#/modules/foundation/client.ts")
  const id = await errorReporter.report(
    toReport("error", new Error("the plants didn't load"), "/garden")
  )
  logs.expectLogged("client.error.reported", {
    kind: "error",
    route: "/garden",
    requestId: id,
  })
})

test("a screen of it that crashes is in the log", async () => {
  const logs = captureLogs()
  const { reportScreen } =
    await import("#/modules/foundation/ui/error-reporting.ts")
  const id = await new Promise((resolve) => {
    reportScreen(
      new Error("no such plant"),
      { route: "/garden", routeId: "/_app/garden" },
      resolve
    )
  })
  logs.expectLogged("client.error.reported", {
    kind: "boundary",
    route: "/garden",
    requestId: id,
  })
})
