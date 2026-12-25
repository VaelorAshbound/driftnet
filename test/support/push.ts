// Notifications in tests: a queue and a push service that only keep what they
// are given.
import {
  pushSubscriptions,
  settings,
} from "../../src/modules/foundation/schema.ts"
import type { Job, PushSender } from "#/modules/foundation"
import { newJobs } from "./jobs.ts"

type Answer = Awaited<ReturnType<PushSender>>["status"] | "no-answer"

/** `devices`: how the push service of each one answers. */
export async function newPush(devices: Answer[], ...jobs: Job[]) {
  const all = await newJobs(...jobs)
  const answers = new Map(
    devices.map((answer, nth) => [`https://fcm.googleapis.com/${nth}`, answer])
  )
  for (const endpoint of answers.keys())
    await all.db
      .insert(pushSubscriptions)
      .values({ endpoint, p256dh: "p", auth: "a", deviceLabel: "Phone" })
  const pushed: Parameters<PushSender>[] = []
  const push: PushSender = async (...sent) => {
    pushed.push(sent)
    const status = answers.get(sent[0].endpoint)
    if (!status || status === "no-answer")
      throw new Error(`no answer from ${sent[0].endpoint}`)
    return { status, pushStatus: 0 }
  }
  return {
    ...all,
    push,
    pushed,
    /** What each push said, on whichever device. */
    said: () => pushed.map(([, payload]) => payload),
    /** From now on. */
    answer: (nth: number, answer: Answer) =>
      void answers.set(`https://fcm.googleapis.com/${nth}`, answer),
    answerOf: (endpoint: string, answer: Answer) =>
      void answers.set(endpoint, answer),
    devices: async () =>
      (await all.db.select().from(pushSubscriptions)).map(
        ({ endpoint }) => endpoint
      ),
    quiet: (start: string, end: string) => {
      const value = {
        timeZone: "UTC",
        quietHours: { start, end },
        sendWindow: { start: "09:00", end: "17:00" },
      }
      return all.db
        .insert(settings)
        .values({ section: "schedule", value })
        .onConflictDoUpdate({ target: settings.section, set: { value } })
    },
  }
}
