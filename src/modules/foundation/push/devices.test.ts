import { createRouterClient } from "@orpc/server"
import { eq } from "drizzle-orm"
import { afterEach, vi } from "vite-plus/test"
import { describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { callOf } from "#test/support/context.ts"
import { captureLogs } from "#test/support/logs.ts"
import { newPush } from "#test/support/push.ts"
import { foundationRouter } from "../api/router.ts"
import { cleanUp } from "../jobs/clean-up.ts"
import { pushSubscriptions } from "../schema.ts"
import { deliver } from "./deliver.ts"

const base64Url = (bytes: ArrayBuffer | Uint8Array<ArrayBuffer>) =>
  Buffer.from(bytes as ArrayBuffer).toString("base64url")

/** As a browser makes them. */
async function newSubscription(path = "phone") {
  const { publicKey } = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  )
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/${path}`,
    expirationTime: null,
    keys: {
      p256dh: base64Url(await crypto.subtle.exportKey("raw", publicKey)),
      auth: base64Url(crypto.getRandomValues(new Uint8Array(16))),
    },
  }
}

async function open(...devices: Parameters<typeof newPush>[0]) {
  const push = await newPush(devices)
  const logs = captureLogs()
  const { push: api } = createRouterClient(foundationRouter, {
    context: callOf({
      db: push.db,
      jobs: push,
      readSession: async () => ({
        cookies: [],
        session: {
          ownerId: newId(),
          sessionId: newId(),
          method: "passkey" as const,
          expiresAt: new Date(Date.now() + 60_000),
        },
      }),
    }),
  })
  const list = async (endpoint?: string) =>
    (await api.get({ endpoint })).devices
  const first = async () => (await list())[0]?.id ?? ""
  return { ...push, api, list, first, logs }
}

afterEach(() => void vi.useRealTimers())

describe("turning notifications on", () => {
  test("puts this browser on the list, and only it learns that", async () => {
    const { api, list, logs } = await open()
    const subscription = await newSubscription()
    const { id } = await api.subscribe({
      subscription,
      deviceLabel: "Chrome on Android",
    })
    const [device] = await list(subscription.endpoint)
    expect(device).toEqual({
      id,
      label: "Chrome on Android",
      createdAt: expect.any(Date),
      isThis: true,
    })
    expect(await list()).toMatchObject([{ isThis: false }])
    logs.expectLogged("push.subscription.added")
    expect(JSON.stringify(logs.lines)).not.toContain("fcm/send")
  })

  test("again in the same browser: one row, with its new keys", async () => {
    const { api, db } = await open()
    const before = await newSubscription()
    const now = await newSubscription()
    const { id } = await api.subscribe({
      subscription: before,
      deviceLabel: "Phone",
    })
    await api.remove({ id, isRemoved: true })
    expect(
      await api.subscribe({ subscription: now, deviceLabel: "Phone" })
    ).toEqual({ id })
    expect(await db.select().from(pushSubscriptions)).toMatchObject([
      { p256dh: now.keys.p256dh, auth: now.keys.auth, removedAt: null },
    ])
  })

  test.each([
    ["another host", { endpoint: "https://example.com/push" }],
    ["a key that is no point", { p256dh: "A".repeat(87) }],
    ["a short secret", { auth: "abc" }],
  ])(
    "%s is refused",
    async (_, { endpoint, ...keys }: Record<string, string>) => {
      const { api, list } = await open()
      const good = await newSubscription()
      const subscription = {
        ...good,
        ...(endpoint && { endpoint }),
        keys: { ...good.keys, ...keys },
      }
      await expect(
        api.subscribe({ subscription, deviceLabel: "Phone" })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" })
      expect(await list()).toEqual([])
    }
  )
})

describe("removing a device", () => {
  test("stops at once, and can be taken back", async () => {
    const push = await open("sent")
    const { api, list, first, logs } = push
    const id = await first()
    expect(await api.remove({ id, isRemoved: true })).toEqual({ changed: true })
    expect(await list()).toEqual([])
    const message = { title: "A", body: "B", url: "/" } as const
    expect(await deliver(push, message)).toBe(0)
    await expect(api.test({ id })).rejects.toMatchObject({ code: "NOT_FOUND" })
    logs.expectLogged("push.subscription.removed")

    expect(await api.remove({ id, isRemoved: false })).toEqual({
      changed: true,
    })
    expect(await deliver(push, message)).toBe(1)
    logs.expectLogged("push.subscription.restored")
    expect(await api.remove({ id, isRemoved: false })).toEqual({
      changed: false,
    })
  })

  test("a day later its row is gone, the others' stay", async () => {
    const { api, db, devices, list } = await open("sent", "sent", "sent")
    const [longGone, justGone] = await list()
    for (const device of [longGone, justGone])
      await api.remove({ id: device?.id ?? "", isRemoved: true })
    await db
      .update(pushSubscriptions)
      .set({ removedAt: new Date(Date.now() - 25 * 60 * 60_000) })
      .where(eq(pushSubscriptions.id, longGone?.id ?? ""))
    await cleanUp.prepare({})?.({ db } as never, {} as never)
    expect(await devices()).toHaveLength(2)
  })
})

describe("the test", () => {
  test("goes to that device only", async () => {
    const { api, first, pushed } = await open("sent", "sent")
    expect(await api.test({ id: await first() })).toEqual({ status: "sent" })
    expect(pushed).toHaveLength(1)
    expect(pushed[0]?.[1]).toMatchObject({ url: "/more/notifications" })
  })

  test("finds out that a browser gets nothing any more", async () => {
    const { api, first, list } = await open("expired")
    expect(await api.test({ id: await first() })).toEqual({ status: "expired" })
    expect(await list()).toEqual([])
  })

  test.each(["rejected", "no-answer"] as const)(
    "%s by the push service: it says so, and the device stays",
    async (answer) => {
      const { api, first, list } = await open(answer)
      await expect(api.test({ id: await first() })).rejects.toMatchObject({
        code: "UPSTREAM_FAILED",
      })
      expect(await list()).toHaveLength(1)
    }
  )
})

describe("what to send", () => {
  test("nothing is muted until you say so; two devices don't undo each other", async () => {
    const { api } = await open()
    expect(await api.get({})).toEqual({
      devices: [],
      mutedKinds: [],
      version: 0,
      quietHours: null,
      quietUntil: null,
    })
    const save = (expectedVersion: number) =>
      api.setMuted({ mutedKinds: ["system"], expectedVersion })
    expect(await save(0)).toEqual({ version: 1 })
    await expect(save(0)).rejects.toMatchObject({ code: "CONFLICT" })
    expect(await api.get({})).toMatchObject({
      mutedKinds: ["system"],
      version: 1,
    })
  })

  test("says when it is quiet, and until when", async () => {
    // At 23:58 the second one below isn't quiet: once a day, that is now.
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-12-01T12:00:00Z"),
    })
    const { api, quiet } = await open()
    await quiet("00:00", "23:59")
    const now = await api.get({})
    expect(now.quietHours).toEqual({
      start: "00:00",
      end: "23:59",
      timeZone: "UTC",
    })
    await quiet("23:59", "23:58")
    expect((await api.get({})).quietUntil).toBeInstanceOf(Date)
  })
})
