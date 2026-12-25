import { sql } from "void/db"

/** For `changed_at`, in every write that changes a lead for others. The write
 *  then has 30 seconds to be saved, or Postgres ends it: readers wait for a
 *  minute, and a change saved later would lie behind their cursor. Only a
 *  clock that jumps back by half a minute could still hide one. */
export const changedNow = sql<Date>`case
  when set_config('transaction_timeout', '30s', true) is not null
  then clock_timestamp() end`
