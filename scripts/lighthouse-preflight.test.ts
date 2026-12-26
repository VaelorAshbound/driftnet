import { execFile } from "node:child_process"
import { createServer as createHttpServer } from "node:http"
import { createRequire } from "node:module"
import { createServer, type Server } from "node:net"
import { afterEach, describe, expect, test } from "vite-plus/test"
import {
  checkLive,
  checkPort,
  portsOf,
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

  test("and every other port it scores a page on", () => {
    expect(portsOf(loadCollect())).toEqual([4320, 4329])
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

  test("a network error is passed on, not called a timeout", async () => {
    const failing: Fetch = () => Promise.reject(new TypeError("fetch failed"))
    await expect(checkLive(URL_, failing)).rejects.toThrow("fetch failed")
  })

  test("an error page fails", async () => {
    expect(await checkLive(URL_, answering(503))).toContain(
      "answered 503, not 200"
    )
  })
})

// The exit code is what package.json's `&&` reads: 0 runs Lighthouse, any
// other stops it. Live mode against a local server, so port 4320 stays free.
describe("the script's exit code", () => {
  function run(url: string): Promise<{ code: number; stderr: string }> {
    return new Promise((resolve) => {
      execFile(
        process.execPath,
        ["scripts/lighthouse-preflight.ts"],
        { env: { ...process.env, LIGHTHOUSE_URL: url } },
        (error, _stdout, stderr) =>
          resolve({ code: error ? Number(error.code) : 0, stderr })
      )
    })
  }

  async function serving(status: number) {
    const server = createHttpServer((_req, res) => {
      res.writeHead(status, status === 302 ? { location: "/sign-in" } : {})
      res.end()
    })
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    const address = server.address()
    if (address === null || typeof address === "string")
      throw new Error("no port")
    return {
      url: `http://127.0.0.1:${address.port}/`,
      close: () => new Promise<void>((done) => server.close(() => done())),
    }
  }

  test("0 when the page answers 200 itself", async () => {
    const site = await serving(200)
    try {
      expect((await run(site.url)).code).toBe(0)
    } finally {
      await site.close()
    }
  })

  test("1, with the reason, when it redirects", async () => {
    const site = await serving(302)
    try {
      const { code, stderr } = await run(site.url)
      expect(code).toBe(1)
      expect(stderr).toContain("answered 302 (to /sign-in), not 200")
    } finally {
      await site.close()
    }
  })

  test("2 when the check can't run", async () => {
    const { code, stderr } = await run("http://127.0.0.1:1/")
    expect(code).toBe(2)
    expect(stderr).toContain("lighthouse-preflight: cannot run")
  })
})
