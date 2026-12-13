import { createRequire } from "node:module"
import { createServer, type Server } from "node:net"
import { afterEach, describe, expect, test } from "vite-plus/test"
import {
  checkLive,
  checkPort,
  targetOf,
  type Fetch,
} from "./lighthouse-preflight.ts"

// DN-6 review: the Lighthouse gate must not pass on the wrong page. LHCI
// only warns when the server it starts never gets ready, then scores
// whatever answers on the port; Lighthouse follows redirects and scores
// the page it lands on.
const require = createRequire(import.meta.url)
const CONFIG = require.resolve("../lighthouserc.cjs")

function loadCollect(live?: string) {
  const before = process.env.LIGHTHOUSE_URL
  if (live === undefined) delete process.env.LIGHTHOUSE_URL
  else process.env.LIGHTHOUSE_URL = live
  delete require.cache[CONFIG]
  try {
    return require(CONFIG).ci.collect
  } finally {
    if (before === undefined) delete process.env.LIGHTHOUSE_URL
    else process.env.LIGHTHOUSE_URL = before
    delete require.cache[CONFIG]
  }
}

describe("targetOf", () => {
  test("the local run checks the port of the server it starts", () => {
    expect(targetOf(loadCollect())).toEqual({ kind: "local", port: 4320 })
  })

  test("the live run checks the URL it scores", () => {
    const url = "https://app.runtimedrift.dev/"
    expect(targetOf(loadCollect(url))).toEqual({ kind: "live", url })
  })
})

describe("checkPort", () => {
  let server: Server | undefined
  afterEach(
    () =>
      new Promise<void>((done) =>
        server ? server.close(() => done()) : done()
      )
  )

  test("a port something answers on fails, naming how to free it", async () => {
    server = createServer()
    await new Promise<void>((done) => server?.listen(0, "localhost", done))
    const address = server.address()
    if (address === null || typeof address === "string")
      throw new Error("no port")
    const problem = await checkPort(address.port)
    expect(problem).toContain(`port ${address.port} is already in use`)
    expect(problem).toContain(`fuser -k -TERM ${address.port}/tcp`)
  })

  test("a free port passes", async () => {
    server = createServer()
    await new Promise<void>((done) => server?.listen(0, "localhost", done))
    const address = server.address()
    if (address === null || typeof address === "string")
      throw new Error("no port")
    await new Promise<void>((done) => server?.close(() => done()))
    server = undefined
    expect(await checkPort(address.port)).toBeUndefined()
  })
})

describe("checkLive", () => {
  const URL_ = "https://app.runtimedrift.dev/"
  const answering =
    (status: number, location?: string): Fetch =>
    async (_url, init) => {
      expect(init.redirect).toBe("manual")
      return new Response(null, {
        status,
        headers: location ? { location } : {},
      })
    }

  test("a page that answers 200 itself passes", async () => {
    expect(await checkLive(URL_, answering(200))).toBeUndefined()
  })

  test("a redirect fails, naming where it goes", async () => {
    const problem = await checkLive(URL_, answering(302, "/sign-in"))
    expect(problem).toContain("answered 302 (to /sign-in), not 200")
  })

  test("a site that never answers stops after the timeout", async () => {
    const hanging: Fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(init.signal?.reason)
        )
      })
    await expect(checkLive(URL_, hanging, 50)).rejects.toThrow(
      `${URL_} did not answer within 0.05 s`
    )
  })

  test("an error page fails", async () => {
    expect(await checkLive(URL_, answering(503))).toContain(
      "answered 503, not 200"
    )
  })
})
