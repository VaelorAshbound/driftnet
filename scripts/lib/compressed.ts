// The built Worker as Cloudflare serves it (DN-98): compressed on its way,
// and each piece sent on at once. `vp preview` compresses nothing, so a page
// measured there is several times as long as the one the owner gets.
import { createServer, request, type Server } from "node:http"
import { constants, createBrotliCompress } from "node:zlib"

const IS_TEXT = /text|javascript|json|svg|manifest/

export async function serveCompressed(
  port: number,
  appPort: number
): Promise<Server> {
  const server = createServer((asked, answer) => {
    const { url, method, headers } = asked
    const host = `localhost:${appPort}`
    const toApp = request(
      {
        port: appPort,
        path: url,
        method,
        headers: { ...headers, host, "accept-encoding": "identity" },
      },
      (from) => {
        const { "content-length": _, ...rest } = from.headers
        const status = from.statusCode ?? 502
        if (!IS_TEXT.test(from.headers["content-type"] ?? "")) {
          answer.writeHead(status, from.headers)
          from.pipe(answer)
          return
        }
        answer.writeHead(status, { ...rest, "content-encoding": "br" })
        // Quick, as for an answer that is made for one request.
        const params = { [constants.BROTLI_PARAM_QUALITY]: 4 }
        const smaller = createBrotliCompress({ params })
        smaller.pipe(answer)
        from.on("data", (piece) => {
          smaller.write(piece)
          smaller.flush()
        })
        from.on("end", () => smaller.end())
      }
    )
    toApp.on("error", () => answer.destroy())
    asked.pipe(toApp)
  })
  await new Promise<void>((done) => server.listen(port, "localhost", done))
  return server
}
