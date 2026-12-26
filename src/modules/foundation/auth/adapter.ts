import { drizzleAdapter } from "better-auth/adapters/drizzle"
import type { PgDatabase, PgQueryResultHKT } from "void/schema-pg"
import { timedQuery } from "../db.ts"
import { authTables } from "./tables.ts"

/** What Better Auth's queries run on: the database, or a transaction. */
export type AuthQueries = Pick<
  PgDatabase<PgQueryResultHKT>,
  "insert" | "select" | "update" | "delete" | "$with" | "with"
>
export type AuthDatabase = AuthQueries & {
  selectDistinctOn: PgDatabase<PgQueryResultHKT>["selectDistinctOn"]
  transaction<T>(work: (tx: AuthQueries) => Promise<T>): Promise<T>
}

/** Everything of the adapter's that runs one query, and its name in the log. */
const QUERIES = {
  create: "create",
  findOne: "find-one",
  findMany: "find-many",
  count: "count",
  update: "update",
  updateMany: "update-many",
  delete: "delete",
  deleteMany: "delete-many",
  consumeOne: "consume-one",
  incrementOne: "increment-one",
} as const

/**
 * Better Auth's queries, through timedQuery like all of ours: a failure is
 * logged with its Postgres code, and what reaches the Worker entry's log no
 * longer quotes the query's values (an email, a password's hash).
 */
export function authAdapter(db: AuthQueries) {
  const connect = drizzleAdapter(db, { provider: "pg", schema: authTables })
  return (options: Parameters<typeof connect>[0]) => {
    const adapter = connect(options)
    const timed = Object.entries(QUERIES).map(([method, name]) => {
      const run = adapter[method as keyof typeof QUERIES] as (
        ...args: unknown[]
      ) => Promise<unknown>
      return [
        method,
        (...args: unknown[]) =>
          timedQuery(`foundation.auth.${name}`, () => run(...args)),
      ]
    })
    const all = { ...adapter, ...Object.fromEntries(timed) } as typeof adapter
    // Its own hands out the queries as they were. It starts none by itself.
    return { ...all, transaction: (work) => work(all) } as typeof adapter
  }
}
