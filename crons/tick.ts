import { defineScheduled } from "void"
import { onTick } from "#/server/jobs"
import { jobsDeps } from "../queues/_deps"

// Seven past, when fewer others start something. An hour apart, so that the
// database can sleep in between.
export const cron = "7 * * * *"

export default defineScheduled(async ({ scheduledTime }) => {
  await onTick(jobsDeps, scheduledTime)
})
