import {
  cleanUp,
  type Job,
  type JobsDeps,
  quietSummary,
  reconcileSpend,
  type RunnerDeps,
  log,
  runMessage,
  tellCapNear,
  tellJobFailed,
  tick,
  withLogContext,
} from "#/modules/foundation"
import { forgetLeads, type LeadsAccess } from "#/modules/leads"

/** Every module's jobs, with what src/server gives them. */
export const jobsOf = (hashKey: LeadsAccess["hashKey"]): readonly Job[] => [
  cleanUp,
  quietSummary,
  reconcileSpend,
  tellCapNear,
  tellJobFailed,
  forgetLeads(hashKey),
]

/** What a queue brings. A message whose run is settled is done with; one
 *  that throws, the queue brings again. */
export async function consume(
  deps: RunnerDeps,
  batch: { messages: readonly { body: unknown; ack: () => void }[] }
): Promise<void> {
  for (const message of batch.messages) {
    try {
      await runMessage(deps, message.body)
    } catch (error) {
      // Void doesn't say what went wrong, and Cloudflare only that it did.
      withLogContext({ entryPoint: "queue" }, () =>
        log.error("job.message.failed", { error })
      )
      throw error
    }
    message.ack()
  }
}

/** Once an hour. */
export const onTick = (deps: JobsDeps, scheduledTime: number): Promise<void> =>
  withLogContext(
    // No runId: the lines about a run have its own.
    { entryPoint: "cron", requestId: crypto.randomUUID() },
    async () => {
      try {
        await tick(deps, new Date(scheduledTime))
      } catch (error) {
        log.error("job.schedule.failed", { error })
        throw error
      }
    }
  )
