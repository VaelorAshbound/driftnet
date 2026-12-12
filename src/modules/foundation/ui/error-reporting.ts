// Browser error reporting (DN-20): window errors, unhandled rejections and
// route error boundaries post to /api/client-errors, where the server logs
// them redacted as client.error.reported. At most 5 reports per page and
// each error once, and a failed send is dropped, so a broken network can't
// turn into a report loop.
import type { ClientErrorReport } from "../contract.ts"

type Send = (url: string, init: RequestInit) => Promise<Response>
type Kind = ClientErrorReport["kind"]

const ENDPOINT = "/api/client-errors"
const MAX_REPORTS = 5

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
  where: { source?: string; line?: number; column?: number } = {}
): ClientErrorReport {
  const isError = error instanceof Error
  return {
    kind,
    message: cut(messageOf(kind, error), 4000),
    route: cut(route, 500),
    ...(where.source ? { source: cut(where.source, 1000) } : {}),
    ...(where.line !== undefined ? { line: where.line } : {}),
    ...(where.column !== undefined ? { column: where.column } : {}),
    ...(isError && error.stack ? { stack: cut(error.stack, 8000) } : {}),
  }
}

export function createErrorReporter(send: Send) {
  const seen = new Set<string>()

  async function report(entry: ClientErrorReport): Promise<void> {
    const key = `${entry.kind}|${entry.message}|${entry.source ?? ""}|${entry.line ?? ""}`
    if (seen.has(key) || seen.size >= MAX_REPORTS) return
    seen.add(key)
    try {
      await send(ENDPOINT, {
        method: "POST",
        keepalive: true,
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(entry),
      })
    } catch {
      return // offline or blocked: never report the reporter
    }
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
