import { randomUUID } from "node:crypto"
import { drizzle } from "drizzle-orm/node-postgres"
import { eq, inArray, like } from "drizzle-orm"
import pg from "pg"
import { afterAll, beforeAll, expect, test } from "vite-plus/test"
import { noAi } from "../support/context.ts"
import {
  type JobMessage,
  notify,
  type PushSender,
  quietSummary,
  runMessage,
} from "#/modules/foundation"
import {
  heldNotifications,
  idempotencyKeys,
  jobRuns,
  pushSubscriptions,
  settings,
} from "../../src/modules/foundation/schema.ts"

// DN-23 acceptance, where the races are real: many connections to one
// Postgres, as the app role. The rest is in src/modules/foundation/push/.
// Nothing goes out: the push service is a list.
const RIVALS = 10
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
  idleTimeoutMillis: 0,
})
const db = drizzle({ client: pool })
const mine = `test-${randomUUID()}`
const endpoint = `https://fcm.googleapis.com/${mine}`
const sections = inArray(settings.section, ["schedule", "notifications"])
const summaries = eq(jobRuns.jobId, quietSummary.id)
let before: (typeof settings.$inferSelect)[]

/** What reached this test's own device, and the queue. */
function newDeps() {
  const said: string[] = []
  const queue: JobMessage[] = []
  const push: PushSender = async (to, { title }) => {
    if (to.endpoint === endpoint) said.push(title)
    return { status: "sent", pushStatus: 201 }
  }
  const send = async (message: JobMessage) => void queue.push(message)
  return {
    deps: { db, jobs: [quietSummary], send, push, ai: noAi },
    said,
    queue,
  }
}

const about = (what: string, title = "3 drafts are ready") =>
  ({
    kind: "drafts-ready",
    title,
    body: "Have a look.",
    url: "/approve",
    dedupeKey: `${mine}:${what}`,
  }) as const

/** From an hour ago till `end` hours from now, on the hour, in UTC. */
async function quiet(start: number, end: number) {
  const hour = (more: number) =>
    `${String((new Date().getUTCHours() + more + 24) % 24).padStart(2, "0")}:00`
  const value = {
    timeZone: "UTC",
    quietHours: { start: hour(start), end: hour(end) },
    sendWindow: { start: "09:00", end: "17:00" },
  }
  await db
    .insert(settings)
    .values({ section: "schedule", value })
    .onConflictDoUpdate({ target: settings.section, set: { value } })
}

beforeAll(async () => {
  const all = Array.from({ length: RIVALS }, () => pool.connect())
  for (const client of await Promise.all(all)) client.release()
  before = await db.select().from(settings).where(sections)
  await db.delete(settings).where(sections)
  await db.delete(jobRuns).where(summaries)
  await db
    .insert(pushSubscriptions)
    .values({ endpoint, p256dh: "p", auth: "a", deviceLabel: "Test" })
})
afterAll(async () => {
  await db
    .delete(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, endpoint))
  await db
    .delete(heldNotifications)
    .where(like(heldNotifications.dedupeKey, `${mine}%`))
  await db.delete(idempotencyKeys).where(like(idempotencyKeys.key, `${mine}%`))
  await db.delete(jobRuns).where(summaries)
  await db.delete(settings).where(sections)
  if (before.length > 0) await db.insert(settings).values(before)
  await pool.end()
})

test("asked for ten times at once, it goes out once", async () => {
  await quiet(2, 4)
  const { deps, said } = newDeps()
  const asked = await Promise.allSettled(
    Array.from({ length: RIVALS }, () => notify(deps, about("race")))
  )
  expect(said).toHaveLength(1)
  const sent = asked.filter(
    (one) => one.status === "fulfilled" && one.value.status === "sent"
  )
  expect(sent).toHaveLength(1)
  expect(await notify(deps, about("race"))).toEqual({
    ok: true,
    status: "duplicate",
  })
})

test("held in quiet hours, then one summary", async () => {
  await quiet(-1, 2)
  const { deps, said, queue } = newDeps()
  const asked = await Promise.all(
    Array.from({ length: RIVALS }, (_, nth) =>
      notify(deps, about(`held-${nth}`, `Draft ${nth}`))
    )
  )
  expect(new Set(asked.map(({ status }) => status))).toEqual(
    new Set(["held-for-quiet-hours"])
  )
  expect(said).toEqual([])
  expect(queue).toHaveLength(1)

  await quiet(2, 4)
  await runMessage(deps, queue[0])
  expect(said).toEqual([`${RIVALS} notifications from quiet hours`])
})
