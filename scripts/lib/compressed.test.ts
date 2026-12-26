import { createServer, request, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { brotliDecompressSync } from "node:zlib"
import { afterEach, expect, test } from "vite-plus/test"
import { serveCompressed } from "./compressed.ts"

const open: Server[] = []
afterEach(() => {
  for (const server of open.splice(0)) server.close().closeAllConnections()
})
const portOf = (server: Server) => (server.address() as AddressInfo).port

/** Our app, which answers in two pieces, and the same one compressed. */
async function both(type: string) {
  let rest = () => {}
  const app = createServer((asked, answer) => {
    answer.writeHead(201, {
      "content-type": type,
      "x-asked": `${asked.method} ${asked.url} ${asked.headers.host}`,
    })
    answer.write("<p>the first piece</p>")
    rest = () => answer.end("<p>the rest</p>")
  })
  await new Promise<void>((done) => app.listen(0, "localhost", done))
  open.push(app)
  const server = await serveCompressed(0, portOf(app))
  open.push(server)
  return { app, port: portOf(server), finish: () => rest() }
}

test("a page goes on piece by piece, and smaller", async () => {
  const { app, port, finish } = await both("text/html; charset=utf-8")
  const pieces: Buffer[] = []
  const headers = await new Promise<Record<string, unknown>>((done, fail) => {
    const asked = request({ port, path: "/leads?view=new" }, (answer) => {
      answer.on("data", (piece: Buffer) => {
        // The rest isn't sent before the first piece is here.
        if (pieces.length === 0) finish()
        pieces.push(piece)
      })
      answer.on("end", () => done({ ...answer.headers, is: answer.statusCode }))
    })
    asked.on("error", fail).end()
  })
  expect(headers).toMatchObject({
    is: 201,
    "content-encoding": "br",
    "x-asked": `GET /leads?view=new localhost:${portOf(app)}`,
  })
  expect(pieces.length).toBeGreaterThan(1)
  expect(brotliDecompressSync(Buffer.concat(pieces)).toString()).toBe(
    "<p>the first piece</p><p>the rest</p>"
  )
})

test("a picture stays as it is", async () => {
  const { port, finish } = await both("image/png")
  const asked = fetch(`http://localhost:${port}/a.png`)
  const answer = await asked
  finish()
  expect(answer.headers.get("content-encoding")).toBeNull()
  expect(await answer.text()).toContain("the first piece")
})

test("an app that is gone is an error, not an endless wait", async () => {
  const { app, port } = await both("text/html")
  app.close().closeAllConnections()
  await expect(fetch(`http://localhost:${port}/`)).rejects.toThrow(
    "fetch failed"
  )
})
