// A PGlite behind a port, for the built Worker in end-to-end tests (ADR 0007).
// PGlite is one Postgres session. Its connections share it by taking turns:
// from a client's first message until Postgres is ready for the next query
// and no transaction is open. (Its maker's own server lets the messages of
// two queries mix, and stops for good after an error; December 2026.)
import type { PGlite } from "@electric-sql/pglite"
import { once } from "node:events"
import { createServer, type AddressInfo, type Socket } from "node:net"

/** Postgres's wire protocol: a client's wish for TLS, and its goodbye. */
const SSL_REQUEST = 80877103
const TERMINATE = "X".charCodeAt(0)
/** ReadyForQuery, idle: the end of an answer with nothing left open. */
const IDLE = Buffer.from("Z\0\0\0\x05I", "latin1")

/** The first whole message in what has arrived. Only a connection's first
 *  ones have no letter before their length. */
function firstMessage(arrived: Buffer, started: boolean) {
  const at = started ? 1 : 0
  if (arrived.length < at + 4) return
  const end = at + arrived.readInt32BE(at)
  return arrived.length < end ? undefined : arrived.subarray(0, end)
}

export async function openPort(postgres: PGlite) {
  let line = Promise.resolve()
  /** Waits for this connection's turn; gives what ends it. */
  const takeTurn = async () => {
    const before = line
    let end = () => {}
    line = new Promise((resolve) => (end = resolve))
    await before
    return end
  }

  async function serve(socket: Socket) {
    let arrived = Buffer.alloc(0)
    let started = false
    let endTurn: (() => void) | undefined
    try {
      for await (const chunk of socket) {
        arrived = Buffer.concat([arrived, chunk as Buffer])
        for (;;) {
          const message = firstMessage(arrived, started)
          if (!message) break
          arrived = arrived.subarray(message.length)
          if (!started && message.readInt32BE(4) === SSL_REQUEST) {
            socket.write("N")
            continue
          }
          if (started && message[0] === TERMINATE) return
          started = true
          endTurn ??= await takeTurn()
          const answer = await postgres.execProtocolRaw(message)
          socket.write(answer)
          if (IDLE.equals(answer.subarray(-IDLE.length))) {
            endTurn()
            endTurn = undefined
          }
        }
      }
    } finally {
      // Gone in the middle of a transaction.
      if (endTurn) await postgres.exec("rollback")
      endTurn?.()
      socket.destroy()
    }
  }

  // A client that hangs up is no trouble of ours.
  const server = createServer((socket) => void serve(socket).catch(() => {}))
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const { port } = server.address() as AddressInfo
  return {
    /** Any name and password will do. */
    url: `postgres://app:any@127.0.0.1:${port}/postgres?sslmode=disable`,
    close: () => server.close(),
  }
}
