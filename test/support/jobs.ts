// Jobs in unit tests: a real, empty Postgres, and a queue that only keeps
// what it is told, so a test decides when a message comes, and how often.
import { eq } from "drizzle-orm"
import {
  type Job,
  type JobMessage,
  type RunnerDeps,
} from "#/modules/foundation"
import { jobRuns } from "../../src/modules/foundation/schema.ts"
import { noAi } from "./context.ts"
import { freshDatabase } from "./database.ts"

export async function newJobs(...jobs: Job[]) {
  const db = await freshDatabase()
  const queue: { message: JobMessage; delaySeconds: number }[] = []
  const deps: RunnerDeps = {
    db,
    jobs,
    push: async () => ({ status: "sent", pushStatus: 201 }),
    ai: noAi,
    send: async (message, delaySeconds) => {
      queue.push({ message, delaySeconds })
    },
  }
  return {
    ...deps,
    /** What the app has no function for. */
    execute: (statement: string) => db.execute(statement),
    queue,
    /** The only run there is, or the one with this id. */
    row: async (id?: string) => {
      const rows = await db
        .select()
        .from(jobRuns)
        .where(id ? eq(jobRuns.id, id) : undefined)
      const [row] = rows
      if (!row || rows.length > 1) throw new Error(`${rows.length} runs`)
      return row
    },
  }
}
