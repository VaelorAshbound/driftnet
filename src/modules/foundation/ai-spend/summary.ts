// What a month has cost, for the owner (SPEC-foundation C4, DN-25).
import { and, gte, lt, sql } from "void/db"
import type { AuthDatabase } from "../auth/adapter.ts"
import type { SpendSummary } from "../contract.ts"
import { timedQuery } from "../db.ts"
import { spendEntries } from "../schema.ts"
import { readCap } from "./caps.ts"
import { LOST_MS, monthOf } from "./ledger.ts"
import { centsOf } from "./money.ts"

const MONTHS_SHOWN = 24

const idOf = (month: Date) => month.toISOString().slice(0, 7)

type Sum = {
  service: SpendSummary["byService"][number]["service"]
  task: string | null
  status: "held" | "unknown" | "settled"
  micros: number
  /** One that was turned away cost nothing, and bought nothing. */
  calls: number
}

/** A call held for longer than it may take has died. The ledger marks it
 *  when it next comes across it; here it is `unknown` from the start. */
async function sumsOf(
  db: AuthDatabase,
  month: Date,
  now: Date
): Promise<Sum[]> {
  const next = new Date(month)
  next.setUTCMonth(next.getUTCMonth() + 1)
  const lostBefore = new Date(now.getTime() - LOST_MS).toISOString()
  const isLost = sql`${spendEntries.status} = 'held' and ${spendEntries.createdAt} <= ${lostBefore}::timestamptz`
  const rows = await timedQuery("spend.summary.sums", () =>
    db
      .select({
        service: spendEntries.service,
        task: spendEntries.task,
        status: spendEntries.status,
        micros: sql`sum(${spendEntries.micros})`.mapWith(Number),
        lostMicros:
          sql`coalesce(sum(${spendEntries.micros}) filter (where ${isLost}), 0)`.mapWith(
            Number
          ),
        lostCalls: sql`count(*) filter (where ${isLost})`.mapWith(Number),
        calls: sql`count(*) filter (where ${spendEntries.micros} > 0)`.mapWith(
          Number
        ),
      })
      .from(spendEntries)
      .where(
        and(
          gte(spendEntries.createdAt, month),
          lt(spendEntries.createdAt, next)
        )
      )
      .groupBy(spendEntries.service, spendEntries.task, spendEntries.status)
  )
  return rows.flatMap(({ lostMicros, lostCalls, ...sum }) => [
    {
      ...sum,
      micros: sum.micros - lostMicros,
      calls: sum.calls - lostCalls,
    },
    { ...sum, status: "unknown", micros: lostMicros, calls: lostCalls },
  ])
}

/** The months with something in them, newest first. Each is looked up by
 *  itself: the ledger only grows, and this never reads all of it. */
async function monthsOf(db: AuthDatabase, thisMonth: Date): Promise<string[]> {
  const first = new Date(thisMonth)
  first.setUTCMonth(first.getUTCMonth() - (MONTHS_SHOWN - 1))
  const day = (month: Date) =>
    sql`${month.toISOString().slice(0, 10)}::timestamp`
  const inMonth = sql`${spendEntries.createdAt} >= start at time zone 'UTC'
    and ${spendEntries.createdAt} < (start + interval '1 month') at time zone 'UTC'`
  const rows = await timedQuery("spend.summary.months", () =>
    db
      .select({ month: sql<string>`to_char(start, 'YYYY-MM')` })
      .from(
        sql`generate_series(${day(first)}, ${day(thisMonth)}, interval '1 month') as start`
      )
      .where(sql`exists (select 1 from ${spendEntries} where ${inMonth})`)
      .orderBy(sql`start desc`)
  )
  return rows.map(({ month }) => month)
}

const microsIn = (sums: readonly Sum[]) =>
  sums.reduce((all, { micros }) => all + micros, 0)

/** One for each `key`, the most expensive first. */
function grouped<K extends string>(
  sums: readonly Sum[],
  key: (sum: Sum) => K | null
) {
  const groups = new Map<K, Sum[]>()
  for (const sum of sums) {
    const name = key(sum)
    if (name !== null) groups.set(name, [...(groups.get(name) ?? []), sum])
  }
  return [...groups]
    .map(([name, members]) => ({
      name,
      micros: microsIn(members),
      calls: members.reduce((all, { calls }) => all + calls, 0),
    }))
    .filter(({ micros }) => micros > 0)
    .toSorted((a, b) => b.micros - a.micros || (a.name < b.name ? -1 : 1))
}

/** `month`: as in "2026-12"; this one, unless it says another. */
export async function readSpend(
  db: AuthDatabase,
  month: string | undefined,
  now = new Date()
): Promise<SpendSummary> {
  const thisMonth = idOf(monthOf(now))
  const id = month ?? thisMonth
  const [cap, sums, months] = await Promise.all([
    readCap(db),
    sumsOf(db, new Date(`${id}-01T00:00:00Z`), now),
    monthsOf(db, monthOf(now)),
  ])
  const held = sums.filter(({ status }) => status === "held")
  const spent = sums.filter(({ status }) => status !== "held")
  const unknown = sums.filter(({ status }) => status === "unknown")
  return {
    ...cap,
    month: id,
    months: [thisMonth, ...months.filter((one) => one !== thisMonth)],
    asOf: now,
    spentCents: centsOf(microsIn(spent)),
    unknownCents: centsOf(microsIn(unknown)),
    heldCents: centsOf(microsIn(held)),
    heldCalls: held.reduce((all, { calls }) => all + calls, 0),
    byService: grouped(spent, ({ service }) => service).map(
      ({ name, micros }) => ({ service: name, cents: centsOf(micros) })
    ),
    byTask: grouped(spent, ({ task }) => task).map(
      ({ name, micros, calls }) => ({
        task: name,
        cents: centsOf(micros),
        calls,
      })
    ),
  }
}

/** Everything that counts against the cap, but not what is only set aside:
 *  most of that comes back. */
export async function spentThisMonth(
  db: AuthDatabase,
  now: Date
): Promise<number> {
  const sums = await sumsOf(db, monthOf(now), now)
  return centsOf(microsIn(sums.filter(({ status }) => status !== "held")))
}
