// Timed outbound fetch (DN-20): one log line per call with the service name,
// host, method, status and duration. Never the path or query string: they
// can carry ids, emails or tokens. Workers tracing records the subrequest
// itself; this line is what we filter and count by service.
import { log } from "../log.ts"

export async function timedFetch(
  service: string,
  input: string | URL | Request,
  init?: RequestInit
): Promise<Response> {
  const request = new Request(input, init)
  const { host } = new URL(request.url)
  const base = { service, host, method: request.method }
  const started = performance.now()
  const elapsedMs = () => Math.round(performance.now() - started)
  try {
    const response = await fetch(request)
    log[response.status >= 500 ? "warn" : "info"](
      "foundation.fetch.completed",
      {
        ...base,
        status: response.status,
        durationMs: elapsedMs(),
      }
    )
    return response
  } catch (error) {
    log.warn("foundation.fetch.failed", {
      ...base,
      error,
      durationMs: elapsedMs(),
    })
    throw error
  }
}
