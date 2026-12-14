import { describe, expect, test } from "vite-plus/test"
import type { ClientErrorReport } from "../contract.ts"
import { redactMessage } from "#/lib/redact.ts"
import { registerServiceWorker } from "./service-worker.ts"

// DN-10 review: register() resolves before the worker installs, so a
// failed install (a precached file that 404s) never rejects. Watching the
// installing worker is the only way to hear about it.
class FakeWorker extends EventTarget {
  state = "installing"
  to(state: string) {
    this.state = state
    this.dispatchEvent(new Event("statechange"))
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null
  update(worker: FakeWorker) {
    this.installing = worker
    this.dispatchEvent(new Event("updatefound"))
  }
}

function setup(register?: () => Promise<FakeRegistration>) {
  const registration = new FakeRegistration()
  const reports: ClientErrorReport[] = []
  const calls: unknown[][] = []
  const container = {
    register: (...args: unknown[]) => {
      calls.push(args)
      return register ? register() : Promise.resolve(registration)
    },
  }
  const done = registerServiceWorker(
    container,
    (report) => {
      reports.push(report)
      return Promise.resolve()
    },
    () => "/leads"
  )
  return { registration, reports, calls, done }
}

const failed = (message: string): ClientErrorReport => ({
  kind: "serviceworker",
  message,
  route: "/leads",
})

describe("registerServiceWorker", () => {
  test("registers /sw.js for the whole app, past the HTTP cache", async () => {
    const { calls, done } = setup()
    await done
    expect(calls).toEqual([["/sw.js", { scope: "/", updateViaCache: "none" }]])
  })

  test("reports a first install that fails", async () => {
    const { registration, reports, done } = setup()
    const worker = new FakeWorker()
    registration.installing = worker
    await done
    worker.to("redundant")
    expect(reports).toEqual([failed("Service worker install failed")])
  })

  test("reports a failed update, found after registering", async () => {
    const { registration, reports, done } = setup()
    await done
    const worker = new FakeWorker()
    registration.update(worker)
    worker.to("redundant")
    expect(reports).toEqual([failed("Service worker install failed")])
  })

  test("says nothing when a worker installs, even if a newer one replaces it later", async () => {
    const { registration, reports, done } = setup()
    await done
    const worker = new FakeWorker()
    registration.update(worker)
    worker.to("installed")
    worker.to("redundant")
    expect(reports).toEqual([])
  })

  // The Install algorithm (Service Workers spec): a newer worker becomes
  // registration.installing before the one it replaces turns redundant;
  // a failed install leaves no installing worker.
  test("says nothing when a newer worker replaces one mid-install", async () => {
    const { registration, reports, done } = setup()
    await done
    const first = new FakeWorker()
    registration.update(first)
    const next = new FakeWorker()
    registration.installing = next
    first.to("redundant")
    registration.update(next)
    expect(reports).toEqual([])
  })

  test("still reports the newer worker if it fails", async () => {
    const { registration, reports, done } = setup()
    await done
    const first = new FakeWorker()
    registration.update(first)
    const next = new FakeWorker()
    registration.installing = next
    first.to("redundant")
    registration.update(next)
    registration.installing = null
    next.to("redundant")
    expect(reports).toEqual([failed("Service worker install failed")])
  })

  test("an update event with no installing worker is ignored", async () => {
    const { registration, reports, done } = setup()
    await done
    registration.dispatchEvent(new Event("updatefound"))
    expect(reports).toEqual([])
  })

  test("reports a registration that fails, instead of rejecting", async () => {
    const { reports, done } = setup(() =>
      Promise.reject(new TypeError("bad script"))
    )
    await done
    expect(reports).toEqual([
      failed("Service worker registration failed: TypeError: bad script"),
    ])
  })

  // DN-34: the server keeps a message only up to its first quote, and
  // Chrome quotes the URLs before its reason, so the phone's report said
  // nothing useful. The reason goes alone.
  test("a registration Chrome refuses keeps Chrome's reason, not the URLs", async () => {
    const { reports, done } = setup(() =>
      Promise.reject(
        new DOMException(
          "Failed to register a ServiceWorker for scope ('https://app.example/') with script ('https://app.example/sw.js'): The user denied permission to use Service Worker.",
          "NotSupportedError"
        )
      )
    )
    await done
    expect(reports).toEqual([
      failed(
        "Service worker registration failed: NotSupportedError: The user denied permission to use Service Worker."
      ),
    ])
  })

  // Made-up wording (Chrome writes "(404)" unquoted): a reason with its own
  // "'): " proves the cut is at the first match, not the last. The server
  // still cuts this one at its quote, as intended (SPEC-foundation §7).
  test("the cut ends at the URLs, not at a later quote in the reason", async () => {
    const { reports, done } = setup(() =>
      Promise.reject(
        new DOMException(
          "Failed to register a ServiceWorker for scope ('https://app.example/') with script ('https://app.example/sw.js'): A bad HTTP response code ('404'): was received.",
          "TypeError"
        )
      )
    )
    await done
    expect(reports).toEqual([
      failed(
        "Service worker registration failed: TypeError: A bad HTTP response code ('404'): was received."
      ),
    ])
  })

  test("a message that only looks like Chrome's stays whole", async () => {
    const { reports, done } = setup(() =>
      Promise.reject(new TypeError("Script error (line 3): x: y"))
    )
    await done
    expect(reports).toEqual([
      failed(
        "Service worker registration failed: TypeError: Script error (line 3): x: y"
      ),
    ])
  })

  // The DN-34 bug end to end: what the phone sends survives the server's
  // redaction with Chrome's reason in it.
  test("Chrome's reason survives the server's redaction", async () => {
    const { reports, done } = setup(() =>
      Promise.reject(
        new DOMException(
          "Failed to register a ServiceWorker for scope ('https://app.example/') with script ('https://app.example/sw.js'): The user denied permission to use Service Worker.",
          "NotSupportedError"
        )
      )
    )
    await done
    expect(redactMessage(reports[0]?.message ?? "")).toBe(
      "Service worker registration failed: NotSupportedError: The user denied permission to use Service Worker."
    )
  })
})
