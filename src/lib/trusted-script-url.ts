// The two addresses the app loads code from by hand. Where Trusted Types are
// asked for (src/lib/csp.ts, report-only: DN-31), the browser wants to see
// that an address was checked, not just any text.

export const SCRIPT_URLS = [
  "/sw.js",
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
] as const
type ScriptUrl = (typeof SCRIPT_URLS)[number]

type Rules = { createScriptURL: (url: string) => string }
type Policy = { createScriptURL: (url: string) => unknown }
type Host = {
  trustedTypes?: { createPolicy: (name: string, rules: Rules) => Policy }
}

const rules: Rules = {
  createScriptURL(url) {
    if (SCRIPT_URLS.some((known) => known === url)) return url
    throw new TypeError("not one of the app's scripts")
  },
}

let policy: Policy | undefined

/** `url`, vouched for. To TypeScript it stays text: its own types for
 *  `script.src` and `register()` know nothing else. */
export function trustedScriptUrl(
  url: ScriptUrl,
  host: Host = globalThis as Host
): string {
  policy ??= host.trustedTypes?.createPolicy("driftnet", rules)
  return (policy?.createScriptURL(url) ?? url) as string
}
