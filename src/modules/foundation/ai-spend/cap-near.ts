// Tells the owner once a month that the cap is near, or reached (DN-25).
import { z } from "zod"
import { capLevel, nextStart } from "#/lib/spend-cap.ts"
import type { AuthDatabase } from "../auth/adapter.ts"
import { defineJob, type JobsDeps } from "../jobs/define.ts"
import { enqueue } from "../jobs/enqueue.ts"
import { notify, wasNotified } from "../push/notify.ts"
import { readCap } from "./caps.ts"
import { spentThisMonth } from "./summary.ts"

const dedupeKeyOf = (month: string) => `cap-near:${month}`

async function look(db: AuthDatabase, now: Date) {
  const [{ capCents }, spentCents] = await Promise.all([
    readCap(db),
    spentThisMonth(db, now),
  ])
  return { level: capLevel(spentCents, capCents), capCents, spentCents }
}

export const tellCapNear = defineJob({
  id: "foundation.tell-cap-near",
  title: "Tell you that the cap is near",
  payload: z.object({ month: z.string() }),
  maxAttempts: 5,
  timeoutSeconds: 60,
  async run({ month }, { db }, tools) {
    const now = new Date()
    const { level, capCents, spentCents } = await look(db, now)
    const isOver = now.toISOString().slice(0, 7) !== month
    if (isOver || (level !== "near" && level !== "reached"))
      return { status: "skipped", reason: "There is room again." }
    const percent = Math.floor((spentCents / capCents) * 100)
    const { status } = await notify(
      { db, ...tools },
      {
        kind: "system",
        title:
          level === "near"
            ? "The monthly cap is near"
            : "The monthly cap is reached",
        body:
          level === "near"
            ? `${percent}% is used. AI pauses when the next call might not fit.`
            : `AI is paused until ${nextStart(month)}, or until you raise it.`,
        url: "/more/costs",
        dedupeKey: dedupeKeyOf(month),
      }
    )
    return { status: "done", summary: status }
  },
})

/** Once an hour. */
export async function askIfCapNear(deps: JobsDeps, now: Date): Promise<void> {
  const { level } = await look(deps.db, now)
  if (level !== "near" && level !== "reached") return
  const month = now.toISOString().slice(0, 7)
  if (await wasNotified(deps.db, dedupeKeyOf(month))) return
  // Each hour anew: an estimate corrected or a cap raised meanwhile ends the
  // run without a word, and it can be near again.
  const idempotencyKey = now.toISOString().slice(0, 13)
  await enqueue(deps, tellCapNear, { month }, { idempotencyKey })
}
