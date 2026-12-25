import { describe, expect, test, vi } from "vite-plus/test"
import {
  FALLBACK,
  notificationFor,
  openFromNotification,
  type Clients,
  type WindowClient,
} from "./sw-push"

// DN-9: what the service worker does with a push and with a tap on its
// notification (ADR 0001). src/sw.ts wires these to the events;
// e2e/push.spec.ts delivers a real push to the built worker.

const ORIGIN = "https://app.runtimedrift.dev"
const json = (value: unknown) => ({ json: () => value })

describe("notificationFor", () => {
  test("shows the sent title and body, with the app icon and badge", () => {
    const shown = notificationFor(
      json({ title: "Driftnet", body: "3 replies", url: "/inbox?from=push" })
    )
    expect(shown).toEqual({
      title: "Driftnet",
      options: {
        body: "3 replies",
        icon: "/icons/icon-192.png",
        badge: "/icons/monochrome-512.png",
        lang: "en",
        data: { url: "/inbox?from=push" },
      },
    })
  })

  // Chrome requires a notification for every push (userVisibleOnly), so a
  // push we can't read still shows one, opening the app's start page.
  test.each([
    ["no data", null],
    ["data that isn't JSON", { json: () => JSON.parse("{") as unknown }],
    ["JSON of the wrong shape", json({ title: 3 })],
    ["an empty title", json({ title: "", body: "x", url: "/" })],
    [
      "a URL to another site",
      json({ title: "T", body: "x", url: "https://evil.example/" }),
    ],
    [
      "a protocol-relative URL",
      json({ title: "T", body: "x", url: "//evil.example/" }),
    ],
    [
      "a backslash URL",
      json({ title: "T", body: "x", url: "/\\evil.example" }),
    ],
    [
      "a tab that hides a second slash",
      json({ title: "T", body: "x", url: "/\t/evil.example" }),
    ],
    [
      "a newline that hides a second slash",
      json({ title: "T", body: "x", url: "/\n/evil.example" }),
    ],
    ["no body", json({ title: "T", url: "/" })],
    ["a body that isn't a string", json({ title: "T", body: 3, url: "/" })],
  ])("%s shows the fallback", (_, data) => {
    expect(notificationFor(data)).toEqual({
      title: FALLBACK.title,
      options: {
        body: FALLBACK.body,
        icon: "/icons/icon-192.png",
        badge: "/icons/monochrome-512.png",
        lang: "en",
        data: { url: "/" },
      },
    })
  })

  test("carries the tag that keeps one sent twice from showing twice", () => {
    const push = { title: "A", body: "B", url: "/", tag: "drafts" }
    const shown = (value: unknown) =>
      notificationFor({ json: () => value }).options
    expect(shown(push).tag).toBe("drafts")
    expect(shown({ ...push, tag: "" })).not.toHaveProperty("tag")
    expect(shown({ ...push, tag: 1 })).not.toHaveProperty("tag")
  })

  test("a long title or body is cut, not dropped", () => {
    const shown = notificationFor(
      json({ title: "t".repeat(200), body: "b".repeat(500), url: "/" })
    )
    expect(shown.title).toHaveLength(60)
    expect(shown.options.body).toHaveLength(140)
  })

  test("cutting counts characters, so an emoji is never split", () => {
    const shown = notificationFor(
      json({
        title: `${"t".repeat(59)}😀!`,
        body: `${"b".repeat(139)}😀!`,
        url: "/",
      })
    )
    expect(shown.title).toBe(`${"t".repeat(59)}😀`)
    expect(shown.options.body).toBe(`${"b".repeat(139)}😀`)
  })
})

/** A window the worker can see, with spies on what it is asked to do. */
function windowAt(url: string, controlled = true) {
  const focus = vi.fn<WindowClient["focus"]>(async () => client)
  const navigate = vi.fn<WindowClient["navigate"]>(async (to) => {
    if (!controlled) throw new TypeError("not controlled")
    return { ...client, url: to }
  })
  const client: WindowClient = { url, focus, navigate }
  return { client, focus, navigate }
}

function clientsWith(windows: WindowClient[]) {
  const matchAll = vi.fn<Clients["matchAll"]>(async () => windows)
  const openWindow = vi.fn<Clients["openWindow"]>(async () => null)
  return { clients: { matchAll, openWindow }, matchAll, openWindow }
}

describe("openFromNotification", () => {
  test("focuses a window already on the page", async () => {
    const page = windowAt(`${ORIGIN}/spike/push?from=push`)
    const start = windowAt(`${ORIGIN}/`)
    const { clients, matchAll, openWindow } = clientsWith([
      start.client,
      page.client,
    ])
    await openFromNotification(clients, ORIGIN, {
      url: "/spike/push?from=push",
    })
    expect(page.focus).toHaveBeenCalled()
    expect(page.navigate).not.toHaveBeenCalled()
    expect(start.navigate).not.toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
    expect(matchAll).toHaveBeenCalledWith({
      type: "window",
      includeUncontrolled: true,
    })
  })

  test("otherwise moves the app's open window to the page", async () => {
    const app = windowAt(`${ORIGIN}/`)
    const { clients, openWindow } = clientsWith([app.client])
    await openFromNotification(clients, ORIGIN, {
      url: "/spike/push?from=push",
    })
    expect(app.navigate).toHaveBeenCalledWith(`${ORIGIN}/spike/push?from=push`)
    expect(app.focus).toHaveBeenCalled()
    expect(openWindow).not.toHaveBeenCalled()
  })

  test("moves the most recently focused window (matchAll's first)", async () => {
    const recent = windowAt(`${ORIGIN}/`)
    const older = windowAt(`${ORIGIN}/other`)
    const { clients } = clientsWith([recent.client, older.client])
    await openFromNotification(clients, ORIGIN, { url: "/spike/push" })
    expect(recent.navigate).toHaveBeenCalledWith(`${ORIGIN}/spike/push`)
    expect(older.navigate).not.toHaveBeenCalled()
    expect(older.focus).not.toHaveBeenCalled()
  })

  // Only focus needs the tap's permission to act on a window, and it lapses:
  // focus first, then move.
  test("focuses the window before it moves it", async () => {
    const app = windowAt(`${ORIGIN}/`)
    const { clients } = clientsWith([app.client])
    await openFromNotification(clients, ORIGIN, { url: "/spike/push" })
    const [focused] = app.focus.mock.invocationCallOrder
    const [moved] = app.navigate.mock.invocationCallOrder
    expect(focused).toBeLessThan(moved ?? 0)
  })

  test("a window that won't take focus is not opened a second time", async () => {
    const app = windowAt(`${ORIGIN}/`)
    app.focus.mockRejectedValue(new TypeError("not allowed to focus"))
    const { clients, openWindow } = clientsWith([app.client])
    await expect(
      openFromNotification(clients, ORIGIN, { url: "/spike/push" })
    ).rejects.toThrow("not allowed to focus")
    expect(openWindow).not.toHaveBeenCalled()
  })

  test("opens a window when the open one can't be moved", async () => {
    const app = windowAt(`${ORIGIN}/`, false)
    const { clients, openWindow } = clientsWith([app.client])
    await openFromNotification(clients, ORIGIN, { url: "/spike/push" })
    expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}/spike/push`)
  })

  test("opens a window when the app isn't open", async () => {
    const { clients, openWindow } = clientsWith([])
    await openFromNotification(clients, ORIGIN, { url: "/spike/push" })
    expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}/spike/push`)
  })

  test.each([
    ["no data", null],
    ["another site", { url: "https://evil.example/" }],
    ["a protocol-relative URL", { url: "//evil.example/x" }],
    ["a URL that isn't a string", { url: 7 }],
    ["a backslash URL", { url: "/\\evil.example" }],
    ["a tab that hides a second slash", { url: "/\t/evil.example" }],
  ])("%s opens the start page, never another site", async (_, data) => {
    const { clients, openWindow } = clientsWith([])
    await openFromNotification(clients, ORIGIN, data)
    expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}/`)
  })
})
