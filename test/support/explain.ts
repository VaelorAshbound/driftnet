import type { PGlite } from "@electric-sql/pglite"
import type { PgliteDatabase } from "drizzle-orm/pglite"

/** How Postgres would do the queries of this work: the queries themselves,
 *  not copies of them. Without the ways it only takes while tables are small.
 *  What runs inside a transaction isn't seen. */
export async function plansOf(
  db: PgliteDatabase,
  work: () => Promise<unknown>
): Promise<string[]> {
  const { $client } = db as PgliteDatabase & { $client: PGlite }
  const asked: [string, unknown[]][] = []
  const query = $client.query.bind($client)
  $client.query = (text, values, options) => {
    asked.push([text, values ?? []])
    return query(text, values, options)
  }
  try {
    await work()
  } finally {
    $client.query = query
  }
  await $client.exec("set enable_seqscan = off; set enable_bitmapscan = off")
  try {
    const plans: string[] = []
    for (const [text, values] of asked) {
      const { rows } = await query<{ "QUERY PLAN": string }>(
        `explain ${text}`,
        values
      )
      plans.push(rows.map((row) => row["QUERY PLAN"]).join("\n"))
    }
    return plans
  } finally {
    await $client.exec("reset enable_seqscan; reset enable_bitmapscan")
  }
}
