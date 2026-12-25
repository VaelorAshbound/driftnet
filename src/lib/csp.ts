// Content-Security-Policy (DN-6, SPEC-foundation §7: strict, no
// 'unsafe-inline'). Pages get pageCsp() with a fresh nonce per request
// (src/router.tsx makes it, src/routes/__root.tsx sends the header, and
// TanStack Start puts it on every script and style tag it renders).
// Everything else, JSON, files, redirects, gets NO_CONTENT_CSP: the Worker
// entry fills it in (src/server/entry.ts) and public/_headers sets it on
// static files.

const NONCE = /^[A-Za-z0-9_-]+$/

/** The policy for one HTML page; `nonce` is that request's. */
export function pageCsp(nonce: string): string {
  if (!NONCE.test(nonce)) throw new Error("pageCsp: not a nonce")
  return [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}'`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self'",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; ")
}

/**
 * The sign-in page's: Turnstile (DN-17) draws its box in a frame from
 * Cloudflare. Its script needs no mention: it carries the nonce, and passes
 * it on to what it loads itself.
 */
export function signInCsp(nonce: string): string {
  return `${pageCsp(nonce)}; frame-src https://challenges.cloudflare.com`
}

/** Where the browser reports what it refused (src/server/csp-reports.ts). */
export const REPORTING_ENDPOINTS = 'csp="/api/csp-reports"'

/** `policy`, and what it refuses is reported (DN-31). */
export const withReports = (policy: string) => `${policy}; report-to csp`

/**
 * What a page is sent with its policy. Trusted Types only report: a text put
 * where a script or HTML is expected (DOM XSS), or an address no policy
 * vouched for (trusted-script-url.ts), shows in the logs and still works.
 */
export const pageHeaders = (policy: string) => ({
  "Content-Security-Policy": withReports(policy),
  "Content-Security-Policy-Report-Only": withReports(
    "require-trusted-types-for 'script'"
  ),
  "Reporting-Endpoints": REPORTING_ENDPOINTS,
})

/** For any answer that is not a page: it may load and run nothing. */
export const NO_CONTENT_CSP =
  "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"

/**
 * For /sw.js (public/_headers, DN-10). A worker's own fetches follow its
 * script's CSP, and precaching fetches the app's files: same origin only.
 * img-src: a notification's icon and badge load under this policy too
 * (DN-9; e2e/push.spec.ts catches them being blocked).
 */
export const SW_CSP = "default-src 'none'; connect-src 'self'; img-src 'self'"

/** 128 random bits, base64url (22 characters). */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "")
}
