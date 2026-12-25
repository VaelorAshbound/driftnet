// DN-9: what the service worker does with a push message and with a tap on
// its notification (ADR 0001). Pure functions over the few browser objects
// they need; src/sw.ts wires them to the "push" and "notificationclick"
// events. A push's data passed through Google, so it is read as untrusted:
// only a title, a body and an in-app path, all checked.

/** Shown when a push can't be read: Chrome needs a notification anyway. */
export const FALLBACK = {
  title: "Driftnet",
  body: "Something new. Open the app.",
} as const

// Android cuts longer text in the shade anyway; SPEC-foundation C5 keeps
// messages short and free of lead data.
const MAX_TITLE = 60
const MAX_BODY = 140

export type Shown = {
  title: string
  options: {
    body: string
    icon: string
    badge: string
    lang: string
    data: { url: string }
    tag?: string
  }
}

const PROBE = "https://probe.invalid"

/**
 * A path on this app. Checked by parsing, not by its first characters:
 * "//host", "/\\host" and "/<tab>/host" all lead to another site.
 */
function inAppPath(value: unknown): value is `/${string}` {
  return (
    typeof value === "string" &&
    value.startsWith("/") &&
    new URL(value, PROBE).origin === PROBE
  )
}

function readPush(data: { json(): unknown } | null) {
  try {
    const value = data?.json()
    if (typeof value !== "object" || value === null) return null
    const { title, body, url, tag } = value as Record<string, unknown>
    if (typeof title !== "string" || title === "") return null
    if (typeof body !== "string" || !inAppPath(url)) return null
    const isTag = typeof tag === "string" && tag !== ""
    return { title, body, url, tag: isTag ? tag : undefined }
  } catch {
    return null
  }
}

/** The first `max` characters (code points: an emoji is never split). */
function cut(text: string, max: number): string {
  return Array.from(text).slice(0, max).join("")
}

/** The notification for one push (PushEvent.data, or null). */
export function notificationFor(data: { json(): unknown } | null): Shown {
  const push = readPush(data) ?? { ...FALLBACK, url: "/", tag: undefined }
  return {
    title: cut(push.title, MAX_TITLE),
    options: {
      body: cut(push.body, MAX_BODY),
      // The app icon beside the text; the monochrome one in the status bar,
      // where Android masks it to a silhouette (MDN, showNotification).
      icon: "/icons/icon-192.png",
      badge: "/icons/monochrome-512.png",
      lang: "en",
      data: { url: push.url },
      // One with the same tag takes its place: sent twice, it shows once.
      ...(push.tag && { tag: push.tag }),
    },
  }
}

export type WindowClient = {
  url: string
  focus(): Promise<WindowClient>
  navigate(url: string): Promise<WindowClient | null>
}

export type Clients = {
  matchAll(options: {
    type: "window"
    includeUncontrolled: true
  }): Promise<readonly WindowClient[]>
  openWindow(url: string): Promise<unknown>
}

/** Where a tap leads: the notification's in-app path, else the start page. */
function targetOf(origin: string, data: unknown): string {
  const url = (data as { url?: unknown } | null)?.url
  return new URL(inAppPath(url) ? url : "/", origin).href
}

/**
 * Brings the app to the notification's page: a window already there gets
 * focus; otherwise the most recently focused window gets focus and moves
 * there; otherwise (no window, or one this worker doesn't control) a new one
 * opens. A browser tab of the app counts as a window too: if one was used
 * more recently than the installed app, the tap brings up that tab.
 */
export async function openFromNotification(
  clients: Clients,
  origin: string,
  data: unknown
): Promise<void> {
  const target = targetOf(origin, data)
  const windows = await clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  })
  const there = windows.find((client) => client.url === target)
  if (there) {
    await there.focus()
    return
  }
  const [open] = windows
  if (open) {
    // Focus first: only focus needs the tap's permission, which lapses
    // while a slow window loads. A window that refuses focus fails the tap
    // rather than opening the page a second time.
    await open.focus()
    try {
      await open.navigate(target)
      return
    } catch {
      // Only a window this worker controls can be moved: open a new one.
    }
  }
  await clients.openWindow(target)
}
