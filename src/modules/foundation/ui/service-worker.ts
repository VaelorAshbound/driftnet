// Registers the service worker (DN-10, ADR 0002) and reports when it
// can't be installed. register() resolves before the worker installs, so a
// failed install (one precached file that 404s) never rejects: the only
// sign is an installing worker that turns "redundant" without ever having
// installed. Reports go to /api/client-errors (kind "serviceworker").
import type { ClientErrorReport } from "../contract.ts"

type Worker = EventTarget & { state: string }
type Registration = EventTarget & { installing: Worker | null }
type Container = {
  register: (
    url: string,
    options: { scope: string; updateViaCache: "none" }
  ) => Promise<Registration>
}
type Report = (report: ClientErrorReport) => Promise<void>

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
      // later replaced, and one a newer worker replaced mid-install (the
      // newer one is already `installing` when this fires; after a failed
      // install nothing is: Service Workers spec, Install).
      const replaced =
        registration.installing !== null && registration.installing !== worker
      if (worker.state === "redundant" && !installed && !replaced)
        fail("Service worker install failed")
    })
  }

  // updateViaCache "none": update checks for /sw.js skip the HTTP cache.
  const registration = await container
    .register("/sw.js", { scope: "/", updateViaCache: "none" })
    .catch((error: unknown) => {
      const reason =
        error instanceof Error
          ? `${error.name}: ${error.message}`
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
