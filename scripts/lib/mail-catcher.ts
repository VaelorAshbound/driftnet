// A Resend of the tests' own (DN-19): takes every mail the app sends and
// leaves it in a folder. Nothing goes out.
import { once } from "node:events"
import {
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { json } from "node:stream/consumers"

export type CaughtMail = { to: string[]; subject: string; text: string }

/** Gives its address, for RESEND_URL. `folder` is emptied first. */
export async function catchMail(folder: string): Promise<string> {
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  let caught = 0
  const server = createServer(async (request, response) => {
    const mail = await json(request)
    caught += 1
    const name = String(caught).padStart(4, "0")
    writeFileSync(`${folder}/${name}.json`, JSON.stringify(mail))
    response.setHeader("content-type", "application/json")
    response.end(JSON.stringify({ id: `caught-${name}` }))
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const { port } = server.address() as AddressInfo
  return `http://127.0.0.1:${port}`
}

/** All so far, the oldest first. */
export const caughtMail = (folder: string): CaughtMail[] =>
  readdirSync(folder)
    .toSorted()
    .map(
      (name) =>
        JSON.parse(readFileSync(`${folder}/${name}`, "utf8")) as CaughtMail
    )
