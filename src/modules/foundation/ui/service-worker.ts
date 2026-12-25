// Registers the service worker (DN-10, ADR 0002) and reports when it
// can't be installed. register() resolves before the worker installs, so a
// failed install (one precached file that 404s) never rejects: the only
// sign is an installing worker that turns "redundant" without ever having
// installed. Reports go to /api/client-errors (kind "serviceworker").
import { trustedScriptUrl } from "#/lib/trusted-script-url"
import type { ClientErrorReport } from "../contract.ts"

type Worker = EventTarget & { state: string }
type Registration = EventTarget & { installing: Worker | null }
type Container = {
  register: (
    url: string,
    options: { scope: string; updateViaCache: "none" }
  ) => Promise<Registration>
}
type Report = (report: ClientErrorReport) => Promise<unknown>

const AFTER_URLS = "'): "

/**
 * Chrome's refusals read "Failed to register a ServiceWorker for scope
 * ('…') with script ('…'): <reason>". The server keeps a message only up to
 * its first quote (lib/redact.ts), which would leave no reason: send the
 * text after the quoted URLs. A URL can't hold "'): " (its space is
 * escaped), so the first match ends them. Other messages go whole.
 */
function chromeReason(message: string): string {
  const end = message.indexOf(AFTER_URLS)
  return end === -1 ? message : message.slice(end + AFTER_URLS.length)
}

export async function registerServiceWorker(
  container: Container,
  report: Report,
  route: () => string
): Promise<void> {
  const fail = (message: string) =>
    void report({ kind: "serviceworker", message, route: route() })

  const watch = (registration: Registration, worker: Worker | null) => {
    if (!worker) return
    let installed = false
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed") installed = true
      // Ends redundant without failing: a worker that installed and is
      // later replaced. Also skipped, defensively: one that ends redundant
      // while a different worker is `installing`. The spec's job queue
      // installs one worker at a time, so that shouldn't occur. A failed
      // install is still reported: the failing worker is still
      // `installing` when this fires (Service Workers spec, Install).
      const replaced =
        registration.installing !== null && registration.installing !== worker
      if (worker.state === "redundant" && !installed && !replaced)
        fail("Service worker install failed")
    })
  }

  // updateViaCache "none": update checks for /sw.js skip the HTTP cache.
  const registration = await container
    .register(trustedScriptUrl("/sw.js"), {
      scope: "/",
      updateViaCache: "none",
    })
    .catch((error: unknown) => {
      const reason =
        error instanceof Error
          ? `${error.name}: ${chromeReason(error.message)}`
          : String(error)
      fail(`Service worker registration failed: ${reason}`)
      return null
    })
  if (!registration) return
  watch(registration, registration.installing)
  registration.addEventListener("updatefound", () =>
    watch(registration, registration.installing)
  )
}
