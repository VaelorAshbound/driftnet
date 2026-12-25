import { execFileSync } from "node:child_process"
import { once } from "node:events"
import { mkdtempSync, readFileSync } from "node:fs"
import { request } from "node:http"
import { createServer } from "node:https"
import type { AddressInfo } from "node:net"
import { join } from "node:path"

/**
 * The app at `origin`, over https, as in production: a browser sends its
 * reports to nothing else (DN-31). To the app every request looks as if made
 * to itself. `folder` gets a certificate that is used once.
 */
export async function httpsFront(origin: string, folder: string) {
  const at = mkdtempSync(join(folder, "tls-"))
  const [key, cert] = [join(at, "key.pem"), join(at, "cert.pem")]
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=localhost",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:prime256v1",
      "-addext",
      "subjectAltName=DNS:localhost",
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { stdio: "ignore" }
  )
  let front = ""
  const server = createServer(
    { key: readFileSync(key), cert: readFileSync(cert) },
    async (asked, answer) => {
      const parts: Buffer[] = []
      for await (const part of asked) parts.push(part as Buffer)
      const toApp = (text: string) => text.replaceAll(front, origin)
      const body = Buffer.concat(parts)
      const isReport = asked.headers["content-type"]?.includes("reports+json")
      const sent = isReport ? Buffer.from(toApp(body.toString())) : body
      const headers = { ...asked.headers, host: new URL(origin).host }
      if (headers.origin) headers.origin = toApp(headers.origin)
      if (sent.length > 0) headers["content-length"] = String(sent.length)
      request(
        new URL(asked.url ?? "/", origin),
        { method: asked.method, headers },
        (from) => {
          answer.writeHead(from.statusCode ?? 502, from.headers)
          from.pipe(answer)
        }
      )
        .on("error", () => answer.destroy())
        .end(sent)
    }
  )
  server.listen(0, "localhost")
  await once(server, "listening")
  front = `https://localhost:${(server.address() as AddressInfo).port}`
  return {
    origin: front,
    async close() {
      server.closeAllConnections()
      server.close()
      await once(server, "close")
    },
  }
}
