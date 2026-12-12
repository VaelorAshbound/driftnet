// The security headers on every answer (DN-6, SPEC-foundation §7). The
// Worker sets them on what it answers itself (pages, /api, its 404:
// src/server/entry.ts); public/_headers sets the same list on static
// files, which never pass through the Worker (gotchas, "Launching a Void
// site") as long as it has no assets binding and no run_worker_first
// (e2e/built-worker.spec.ts checks). A test keeps the two lists equal. The Content-Security-Policy is per
// request (a nonce for each page), so it is set apart from this list.
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  // HTTPS only, for this host alone: no includeSubDomains (other sites live
  // on runtimedrift.dev) and no preload (owner, 2026-12-12).
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  // A private app: never in a search index (robots.txt says the same).
  "X-Robots-Tag": "noindex, nofollow",
}

/** Sets the list on `headers`, which must be mutable. */
export function setSecurityHeaders(headers: Headers): void {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(name, value)
  }
}
