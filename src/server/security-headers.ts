// The security headers on every answer (DN-6, SPEC-foundation §7). The
// Worker sets them on what it answers itself (pages, /api, its 404:
// src/server/entry.ts); public/_headers sets the same list on static
// files, which never pass through the Worker (gotchas, "Launching a Void
// site"). A test keeps the two equal. The Content-Security-Policy is per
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

/** A copy of `response` carrying the list (its own headers may be immutable). */
export function withSecurityHeaders(response: Response): Response {
  const out = new Response(response.body, response)
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    out.headers.set(name, value)
  }
  return out
}
