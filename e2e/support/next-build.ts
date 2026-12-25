import { createServer, type IncomingMessage } from "node:http"
import type { AddressInfo } from "node:net"

const TEXT = /javascript|html/

async function bodyOf(request: IncomingMessage) {
  const chunks: Uint8Array[] = []
  for await (const chunk of request) chunks.push(chunk as Uint8Array)
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined
}

/**
 * The built app at an address of its own, which a test can deploy a new
 * version to. (Playwright can't answer the browser's own look for a new
 * /sw.js.) The next version is this same build with other file names, all of
 * them, as they are after a change to the entry file, which the rest import:
 * index-abc.js becomes index-abc_1.js. As after a real deploy, the files of
 * the version before are gone from the server.
 */
export async function appWithDeploys(upstream: string) {
  const worker = await (await fetch(`${upstream}/sw.js`)).text()
  // A name can have dots in it: Check.es-abc.js, jobs_._runId-abc.js.
  const files = [...worker.matchAll(/\/assets\/([\w.-]+)\.js/g)].flatMap(
    (m) => m[1] ?? []
  )
  const entry = files.find((file) => file.startsWith("index-"))
  if (!entry) throw new Error("no entry file in /sw.js")
  const known = files.join("|").replaceAll(".", "\\.")
  const names = new RegExp(`(?<![\\w.-])(${known})\\.js`, "g")
  let version = 0
  let down = false
  let signal = Promise.resolve()
  let signalBack = () => {}
  let losesLook = false
  let installTakes = 0
  const suffix = () => (version === 0 ? "" : `_${version}`)

  const server = createServer((request, response) => {
    const answer = async () => {
      const path = request.url ?? "/"
      await signal
      if (losesLook && path === "/sw.js" && request.method === "GET") return
      if (down) return request.socket.destroy()
      // Only the worker's install fetches the icons.
      if (path.startsWith("/icons/"))
        await new Promise((resolve) => setTimeout(resolve, installTakes))
      // By the list: a real name may end in _1 by chance.
      const script = /^\/assets\/([\w.-]+)\.js$/.exec(path)?.[1]
      if (script && !files.some((file) => `${file}${suffix()}` === script))
        return response.writeHead(404).end()
      const { host: _own, ...headers } = request.headers
      const res = await fetch(
        upstream + path.replace(`${suffix()}.js`, ".js"),
        {
          method: request.method ?? "GET",
          headers: headers as Record<string, string>,
          body: await bodyOf(request),
          redirect: "manual",
        }
      )
      const out = Object.fromEntries(res.headers)
      // fetch has unpacked the body, and the names below change its length.
      for (const key of ["content-encoding", "content-length", "etag"])
        delete out[key]
      const body = Buffer.from(await res.arrayBuffer())
      const isText = TEXT.test(res.headers.get("content-type") ?? "")
      return response.writeHead(res.status, out).end(
        isText && version > 0
          ? body
              .toString()
              .replace(names, `$1${suffix()}.js`)
              .replace(
                /driftnet-[0-9a-f]{12}/,
                `driftnet-00000000000${version}`
              )
          : body
      )
    }
    answer().catch(() => response.writeHead(502).end())
  })
  await new Promise<void>((resolve) => server.listen(0, "localhost", resolve))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://localhost:${port}`,
    /** The entry file of the version that is live. */
    entry: () => `http://localhost:${port}/assets/${entry}${suffix()}.js`,
    deploy: ({ installMs = 0 } = {}) => {
      version += 1
      installTakes = installMs
    },
    /** No answer to anything, or answers again. */
    setDown: (now: boolean) => {
      down = now
    },
    /** Takes every request and doesn't answer, until the signal is back:
     *  then also what was asked meanwhile, as on a phone. */
    loseSignal: () => {
      signal = new Promise((resolve) => (signalBack = resolve))
    },
    signalBack: () => signalBack(),
    /** Answers all but the browser's own look for a new version. */
    loseLooks: () => {
      losesLook = true
    },
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}
