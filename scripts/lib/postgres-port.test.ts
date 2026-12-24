import { PGlite } from "@electric-sql/pglite"
import pg from "pg"
import {
  afterAll,
  beforeAll,
  expect,
  onTestFinished,
  test,
} from "vite-plus/test"
import { openPort } from "./postgres-port.ts"

let postgres: PGlite
let port: Awaited<ReturnType<typeof openPort>>
beforeAll(async () => {
  postgres = await PGlite.create()
  await postgres.exec("create table notes (n int)")
  port = await openPort(postgres)
}, 30_000)
afterAll(async () => {
  port.close()
  await postgres.close()
})

async function connect() {
  const client = new pg.Client(port.url)
  await client.connect()
  onTestFinished(() => client.end())
  return client
}
const count = async (client: pg.Client) =>
  (await client.query("select count(*)::int as n from notes")).rows[0]

test("queries from many connections at once don't mix", async () => {
  const clients = await Promise.all(Array.from({ length: 8 }, connect))
  const answers = await Promise.all(
    clients.map(async (client, i) => {
      const sums: number[] = []
      for (const n of [1, 2, 3]) {
        const text = "select $1::int + $2::int as sum"
        sums.push((await client.query(text, [i * 10, n])).rows[0].sum)
      }
      return sums
    })
  )
  expect(answers).toEqual(
    clients.map((_, i) => [i * 10 + 1, i * 10 + 2, i * 10 + 3])
  )
})

test("a transaction keeps the others waiting until it ends", async () => {
  const [one, two] = [await connect(), await connect()]
  await one.query("begin")
  await one.query("insert into notes values (1)")
  const seen = count(two)
  await one.query("insert into notes values (2)")
  await one.query("commit")
  expect(await seen).toEqual({ n: 2 })
})

test("after an error, and after a client that left mid-transaction, it goes on", async () => {
  const one = await connect()
  await expect(one.query("select $1::int", ["x"])).rejects.toThrow("invalid")
  const before = await count(one)
  const gone = new pg.Client(port.url)
  await gone.connect()
  await gone.query("begin")
  await gone.query("insert into notes values (3)")
  await gone.end()
  expect(await count(one)).toEqual(before)
})
