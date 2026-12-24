// Browser error reporting (DN-20): window errors, unhandled rejections and
// route error boundaries post to /api/client-errors, where the server logs
// them redacted as client.error.reported. Each error arrives once, and a
// page sends 5 times in ten minutes at most, failed sends included, so a broken
// network can't turn into a report loop, and an app that stays open for days
// still reports (DN-39).
import type { ClientErrorReport } from "../contract.ts"
import { ServerError } from "./hidden-error.ts"

type Send = (url: string, init: RequestInit) => Promise<Response>
type Kind = ClientErrorReport["kind"]

const ENDPOINT = "/api/client-errors"
const MAX_SENDS = 5
const WINDOW_MS = 10 * 60_000

const cut = (text: string, max: number) => text.slice(0, max)

function messageOf(kind: Kind, error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`
  const what = kind === "unhandledrejection" ? "rejection" : "value"
  return `Non-Error ${what}: ${String(error)}`
}

export function toReport(
  kind: Kind,
  error: unknown,
  route: string,
  where: {
    routeId?: string
    source?: string
    line?: number
    column?: number
  } = {}
): ClientErrorReport {
  const isError = error instanceof Error
  return {
    kind,
    message: cut(messageOf(kind, error), 4000),
    route: cut(route, 500),
    ...(where.routeId ? { routeId: cut(where.routeId, 500) } : {}),
    ...(where.source ? { source: cut(where.source, 1000) } : {}),
    ...(where.line !== undefined ? { line: where.line } : {}),
    ...(where.column !== undefined ? { column: where.column } : {}),
    ...(isError && error.stack ? { stack: cut(error.stack, 8000) } : {}),
  }
}

export function createErrorReporter(send: Send) {
  const seen = new Map<string, Promise<string | undefined>>()
  let sends = 0
  let started = 0

  /** Sends it, once; the id that finds it in the log, when it got there. */
  async function report(entry: ClientErrorReport): Promise<string | undefined> {
    const now = Date.now()
    // Before it started: somebody set the clock back.
    if (now < started || now - started >= WINDOW_MS) {
      started = now
      sends = 0
      seen.clear()
    }
    const key = `${entry.kind}|${entry.message}|${entry.routeId ?? ""}|${entry.source ?? ""}|${entry.line ?? ""}`
    const sent = seen.get(key)
    if (sent || sends >= MAX_SENDS) return sent
    sends += 1
    const id = post(entry).catch(() => {
      // Offline, blocked or refused: it goes again when it happens again.
      seen.delete(key)
      return undefined
    })
    seen.set(key, id)
    return id
  }

  async function post(entry: ClientErrorReport): Promise<string | undefined> {
    const response = await send(ENDPOINT, {
      method: "POST",
      keepalive: true,
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(entry),
    })
    if (!response.ok) throw new Error(`refused: ${response.status}`)
    return response.headers.get("x-request-id") ?? undefined
  }

  function install(target: EventTarget, route: () => string): () => void {
    const onError = (event: Event) => {
      const e = event as ErrorEvent
      void report(
        toReport("error", e.error ?? e.message, route(), {
          source: e.filename || undefined,
          line: e.lineno,
          column: e.colno,
        })
      )
    }
    const onRejection = (event: Event) => {
      const reason = (event as PromiseRejectionEvent).reason
      void report(toReport("unhandledrejection", reason, route()))
    }
    target.addEventListener("error", onError)
    target.addEventListener("unhandledrejection", onRejection)
    return () => {
      target.removeEventListener("error", onError)
      target.removeEventListener("unhandledrejection", onRejection)
    }
  }

  return { report, install }
}

/** The page's reporter; a no-op on the server (server errors log there). */
export const errorReporter = createErrorReporter((url, init) =>
  typeof window === "undefined"
    ? Promise.resolve(new Response(null))
    : fetch(url, init)
)

/**
 * Reports a screen that failed, from its error card (route-error.tsx), as an
 * effect: `show` gets the id that finds it in the log, unless the card has
 * gone by then. An error on the server is in the log already, with its own.
 */
export function reportScreen(
  error: unknown,
  { route, routeId }: { route: string; routeId: string },
  show: (id: string | null | undefined) => void,
  reporter: Pick<typeof errorReporter, "report"> = errorReporter
) {
  let gone = false
  const logged =
    error instanceof ServerError
      ? Promise.resolve(error.requestId)
      : reporter.report(toReport("boundary", error, route, { routeId }))
  void logged.then((id) => {
    if (!gone) show(id)
  })
  return () => {
    gone = true
  }
}
