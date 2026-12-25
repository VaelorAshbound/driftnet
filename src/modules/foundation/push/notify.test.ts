import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { newPush } from "#test/support/push.ts"
import { runMessage } from "../jobs/run.ts"
import { heldNotifications, idempotencyKeys, jobRuns } from "../schema.ts"
import { notify, type Notification } from "./notify.ts"
import { savePreferences } from "./preferences.ts"
import { quietSummary, tagOf } from "./summary.ts"

const drafts: Notification = {
  kind: "drafts-ready",
  title: "3 drafts are ready",
  body: "Have a look before lunch.",
  url: "/approve",
  dedupeKey: "drafts-ready:2026-12-24",
}
const replies: Notification = {
  kind: "reply-received",
  title: "2 new replies",
  body: "In your inbox.",
  url: "/inbox",
  dedupeKey: "reply-received:2026-12-24T22",
}
const at = (now: string) => void vi.setSystemTime(new Date(now))
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T12:00:00Z") })
  return () => void vi.useRealTimers()
})
afterEach(() => vi.restoreAllMocks())

describe("notify", () => {
  test("reaches every device, once", async () => {
    const push = await newPush(["sent", "sent"])
    const logs = captureLogs()
    expect(await notify(push, drafts)).toEqual({ ok: true, status: "sent" })
    const { title, body, url } = drafts
    expect(push.said()).toEqual([
      { title, body, url, tag: expect.stringMatching(/^[0-9a-f]{32}$/) },
      { title, body, url, tag: push.said()[0]?.tag },
    ])
    logs.expectLogged("push.notification.sent", {
      kind: "drafts-ready",
      devices: 2,
    })

    // The count has changed since, what happened is the same.
    const again = { ...drafts, title: "4 drafts are ready" }
    expect(await notify(push, again)).toEqual({ ok: true, status: "duplicate" })
    expect(push.pushed).toHaveLength(2)
    logs.expectLogged("push.notification.duplicate", { kind: "drafts-ready" })
    expect(JSON.stringify(logs.lines)).not.toContain("drafts are ready")
  })

  test("two about different things don't replace each other", async () => {
    const push = await newPush(["sent"])
    await notify(push, drafts)
    await notify(push, replies)
    const [one, other] = push.said()
    expect(one?.tag).not.toBe(other?.tag)
  })

  test("no device: it says so", async () => {
    const push = await newPush([])
    const logs = captureLogs()
    expect(await notify(push, drafts)).toEqual({
      ok: true,
      status: "no-device",
    })
    logs.expectLogged("push.notification.no-device", { kind: "drafts-ready" })
  })

  test("a device that is gone is forgotten, the others still get it", async () => {
    const push = await newPush(["expired", "sent"])
    const logs = captureLogs()
    expect(await notify(push, drafts)).toMatchObject({ status: "sent" })
    expect(await push.devices()).toEqual(["https://fcm.googleapis.com/1"])
    logs.expectLogged("push.subscription.expired", { devices: 1 })
  })

  test("one device that fails doesn't keep the others from it", async () => {
    const push = await newPush(["no-answer", "sent", "rejected"])
    expect(await notify(push, drafts)).toMatchObject({ status: "sent" })
    expect(await push.devices()).toHaveLength(3)
  })

  test.each(["no-answer", "rejected"] as const)(
    "%s from all: it throws, and the next attempt sends it",
    async (answer) => {
      const push = await newPush([answer])
      const logs = captureLogs()
      await expect(notify(push, drafts)).rejects.toThrow(
        "No push service took the notification"
      )
      push.answer(0, "sent")
      expect(await notify(push, drafts)).toMatchObject({ status: "sent" })
      expect(JSON.stringify(logs.lines)).not.toContain("fcm.googleapis.com/0")
    }
  )

  test("why it couldn't be sent is in the log, by name", async () => {
    const push = await newPush(["sent"])
    const logs = captureLogs()
    const failing = async () => {
      throw Object.assign(new Error("not set"), { name: "PushKeyMissing" })
    }
    await expect(notify({ ...push, push: failing }, drafts)).rejects.toThrow(
      "No push service took the notification"
    )
    logs.expectLogged("push.notification.unsent", { reason: "PushKeyMissing" })
  })

  test("an attempt that died in the middle is no duplicate", async () => {
    const push = await newPush(["sent"])
    await notify(push, drafts)
    // As it is between the claim and the end.
    await push.db.update(idempotencyKeys).set({ state: "in-flight" })
    await expect(notify(push, drafts)).rejects.toThrow(
      "notify: drafts-ready is unsettled (CONFLICT)"
    )
    expect(push.pushed).toHaveLength(1)
  })

  test("muted: nothing goes out, and nothing is held", async () => {
    const push = await newPush(["sent"])
    const logs = captureLogs()
    await push.quiet("11:00", "13:00")
    await savePreferences(push.db, {
      mutedKinds: ["drafts-ready"],
      expectedVersion: 0,
    })
    expect(await notify(push, drafts)).toEqual({ ok: true, status: "muted" })
    expect(push.pushed).toEqual([])
    expect(await push.db.select().from(heldNotifications)).toEqual([])
    logs.expectLogged("push.notification.muted", { kind: "drafts-ready" })
  })

  test.each([
    ["no title", { title: "" }, "a title of 1 to 60 characters"],
    ["a long title", { title: "x".repeat(61) }, "a title of 1 to 60"],
    ["no body", { body: "" }, "a body of 1 to 140 characters"],
    ["a long body", { body: "x".repeat(141) }, "a body of 1 to 140"],
    ["no page", { url: "/nowhere" as const }, "no such page in the app"],
  ])("%s is a bug of the caller", async (_, wrong, why) => {
    const push = await newPush(["sent"])
    await expect(notify(push, { ...drafts, ...wrong })).rejects.toThrow(why)
    // An emoji is one character, however many units it takes.
    const title = "🙂".repeat(60)
    const body = "🙂".repeat(140)
    expect(await notify(push, { ...drafts, title, body })).toMatchObject({
      status: "sent",
    })
  })
})

describe("quiet hours", () => {
  test("hold what can wait, and end in one summary", async () => {
    const push = await newPush(["sent"], quietSummary)
    const logs = captureLogs()
    await push.quiet("22:00", "07:00")
    at("2026-12-24T22:30:00Z")
    const held = { ok: true, status: "held-for-quiet-hours" }
    expect(await notify(push, drafts)).toEqual(held)
    expect(await notify(push, replies)).toEqual(held)
    expect(await notify(push, replies)).toMatchObject({ status: "duplicate" })
    expect(push.pushed).toEqual([])
    logs.expectLogged("push.notification.held", { kind: "reply-received" })
    // One job, for when they are over.
    expect(push.queue).toEqual([
      { message: expect.anything(), delaySeconds: 8.5 * 60 * 60 + 30 },
    ])

    at("2026-12-25T07:00:00Z")
    await runMessage(push, push.queue[0]?.message)
    expect(push.said()).toEqual([
      {
        title: "2 notifications from quiet hours",
        body: "3 drafts are ready · 2 new replies",
        url: "/",
        tag: expect.stringMatching(/^[0-9a-f]{32}$/) as string,
      },
    ])
    expect(await push.db.select().from(heldNotifications)).toEqual([])
    expect(await push.row()).toMatchObject({
      status: "done",
      summary: "2 held, sent to 1 device",
    })
  })

  test("the only one comes as it is", async () => {
    const push = await newPush(["sent", "sent"], quietSummary)
    await push.quiet("22:00", "07:00")
    at("2026-12-24T22:30:00Z")
    await notify(push, drafts)
    at("2026-12-25T07:00:00Z")
    await runMessage(push, push.queue[0]?.message)
    const { title, body, url } = drafts
    expect(push.said()[0]).toEqual({
      title,
      body,
      url,
      tag: await tagOf([drafts.dedupeKey]),
    })
    expect(await push.row()).toMatchObject({
      summary: "1 held, sent to 2 devices",
    })
  })

  test.each(["job-failed", "payment-received"] as const)(
    "%s comes through",
    async (kind) => {
      const push = await newPush(["sent"])
      await push.quiet("11:00", "13:00")
      expect(await notify(push, { ...drafts, kind })).toMatchObject({
        status: "sent",
      })
    }
  )

  test("made longer meanwhile: the summary waits for the new end", async () => {
    const push = await newPush(["sent"], quietSummary)
    await push.quiet("22:00", "07:00")
    at("2026-12-24T22:30:00Z")
    await notify(push, drafts)
    await push.quiet("22:00", "08:00")
    at("2026-12-25T07:00:00Z")
    await runMessage(push, push.queue[0]?.message)
    expect(push.pushed).toEqual([])
    expect(push.queue[1]).toMatchObject({ delaySeconds: 60 * 60 + 30 })
    at("2026-12-25T08:00:00Z")
    await runMessage(push, push.queue[1]?.message)
    expect(push.pushed).toHaveLength(1)
  })

  test("nobody answers: what was held stays for the next attempt", async () => {
    const push = await newPush(["no-answer"], quietSummary)
    captureLogs()
    await push.quiet("22:00", "07:00")
    at("2026-12-24T22:30:00Z")
    await notify(push, drafts)
    at("2026-12-25T07:00:00Z")
    await runMessage(push, push.queue[0]?.message)
    expect(await push.db.select().from(heldNotifications)).toHaveLength(1)
    push.answer(0, "sent")
    await runMessage(push, push.queue[1]?.message)
    expect(await push.db.select().from(heldNotifications)).toEqual([])
  })

  test("a night longer than a message can wait: half of it first", async () => {
    const push = await newPush(["sent"], quietSummary)
    await push.quiet("13:00", "11:00")
    at("2026-12-24T13:00:00Z")
    await notify(push, drafts)
    expect(push.queue[0]?.delaySeconds).toBe(12 * 60 * 60)
    at("2026-12-25T01:00:00Z")
    await runMessage(push, push.queue[0]?.message)
    expect(push.pushed).toEqual([])
    expect(push.queue[1]?.delaySeconds).toBe(10 * 60 * 60 + 30)
  })

  test("nothing held any more: nothing to tell", async () => {
    const push = await newPush(["sent"], quietSummary)
    await push.quiet("22:00", "07:00")
    at("2026-12-24T22:30:00Z")
    await notify(push, drafts)
    await push.db.delete(heldNotifications)
    at("2026-12-25T07:00:00Z")
    await runMessage(push, push.queue[0]?.message)
    expect(push.pushed).toEqual([])
    expect(await push.db.select().from(jobRuns)).toMatchObject([
      { status: "skipped", summary: "Nothing was held." },
    ])
  })
})
