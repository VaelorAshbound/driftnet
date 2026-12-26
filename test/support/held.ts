import type { NodePgDatabase } from "drizzle-orm/node-postgres"
import type pg from "pg"
import { expect } from "vite-plus/test"

type Db = NodePgDatabase

function signal<T>() {
  let give: (value: T) => void = () => undefined
  let fail: (error: unknown) => void = () => undefined
  const came = new Promise<T>((resolve, reject) => {
    give = resolve
    fail = reject
  })
  return { came, give, fail }
}

/** One waits for the first, the next one perhaps for that one. */
const WAITING = `
  with recursive waiting (pid) as (
    select $1::int
    union
    select other.pid from pg_stat_activity other
      join waiting on waiting.pid = any(pg_blocking_pids(other.pid))
  )
  select pid from waiting where pid <> $1`

/** Runs `first` up to its commit, then `then`, and lets the first one finish
 *  only when so many others wait for it. */
export async function whileUncommitted<A, B>(
  pool: pg.Pool,
  first: (db: Db) => Promise<A>,
  then: () => Promise<B>,
  {
    db,
    waiting = 1,
    within = 6_000,
  }: { db: Db; waiting?: number; within?: number }
): Promise<[A, B]> {
  const ready = signal<number>()
  const go = signal<undefined>()
  const held: Db = Object.assign(Object.create(db) as Db, {
    transaction: (work: Parameters<Db["transaction"]>[0]) =>
      db.transaction(async (tx) => {
        const answer = await work(tx)
        const { rows } = await tx.execute<{ pid: number }>(
          "select pg_backend_pid() as pid"
        )
        ready.give(rows[0]?.pid ?? 0)
        await go.came
        return answer
      }),
  })
  const one = first(held).catch((error: unknown) => {
    ready.fail(error)
    throw error
  })
  try {
    const pid = await ready.came
    const others = then()
    const all = Promise.all([one, others])
    // Heard below, also when the wait fails first.
    all.catch(() => undefined)
    await expect
      .poll(async () => (await pool.query(WAITING, [pid])).rowCount, {
        timeout: within,
      })
      .toBeGreaterThanOrEqual(waiting)
    go.give(undefined)
    return await all
  } finally {
    go.give(undefined)
  }
}
