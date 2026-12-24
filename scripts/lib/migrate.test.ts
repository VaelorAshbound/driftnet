import { createServer, type AddressInfo } from "node:net"
import { expect, onTestFinished, test } from "vite-plus/test"
import { migrate } from "./migrate.ts"

test("a connection that drops is a reason to read, not a crash", async () => {
  // Says yes to the login (AuthenticationOk, ReadyForQuery), then hangs up
  // on the first query.
  const server = createServer((socket) => {
    socket.once("data", () => {
      socket.write("R\0\0\0\u0008\0\0\0\0Z\0\0\0\u0005I")
      socket.once("data", () => socket.destroy())
    })
  })
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready))
  onTestFinished(() => void server.close())
  const { port } = server.address() as AddressInfo
  await expect(
    migrate(`postgres://driftnet_owner:pw@127.0.0.1:${port}/driftnet`)
  ).rejects.toThrow("Connection terminated unexpectedly")
})
