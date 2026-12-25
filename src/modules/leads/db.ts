import type { PgDatabase, PgQueryResultHKT } from "void/schema-pg"

/** Inside a transaction, or outside of one. */
export type Queries = Pick<
  PgDatabase<PgQueryResultHKT>,
  "select" | "insert" | "update" | "delete" | "$with" | "with"
>
export type Database = Queries & {
  transaction<T>(work: (tx: Queries) => Promise<T>): Promise<T>
}
