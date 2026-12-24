// Which runs are of no interest any more.
import { and, eq, inArray, isNotNull, lt, or, sql } from "void/db"
import { jobRuns } from "../schema.ts"

const SHOWN_MS = 14 * 24 * 60 * 60 * 1000

/** Over for more than 14 days. But each job's latest stays, and so does a
 *  failed one until the owner has tried it again or dismissed it. */
export const isPast = () =>
  and(
    lt(jobRuns.createdAt, new Date(Date.now() - SHOWN_MS)),
    or(
      inArray(jobRuns.status, ["done", "skipped"]),
      and(eq(jobRuns.status, "failed"), isNotNull(jobRuns.dismissedAt))
    ),
    sql`${jobRuns.id} not in (
      select distinct on (job_id) id from ${jobRuns}
      order by job_id, created_at desc, id desc
    )`
  )
