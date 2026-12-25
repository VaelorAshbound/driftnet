// Cloudflare's own script for Turnstile. It may only come from their address
// (their docs: no copy, no proxy), so the page's policy lets it in by nonce
// (src/lib/csp.ts).
import { inTime } from "#/lib/in-time"
import { trustedScriptUrl } from "#/lib/trusted-script-url"
import type { Turnstile } from "./human-check"

/** The parts of `window` it needs (fakes in the tests). */
export type ScriptHost = {
  turnstile?: Turnstile
  document: {
    querySelector(selector: "script[nonce]"): { nonce?: string } | null
    createElement(tag: "script"): HTMLScriptElement
    head: { appendChild(script: HTMLScriptElement): unknown }
  }
}

const loading = new WeakMap<ScriptHost, Promise<Turnstile>>()

async function load(host: ScriptHost): Promise<Turnstile> {
  const script = host.document.createElement("script")
  script.src = trustedScriptUrl(
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
  )
  script.async = true
  script.nonce = host.document.querySelector("script[nonce]")?.nonce ?? ""
  const loaded = new Promise<Turnstile>((resolve, reject) => {
    script.onload = () =>
      host.turnstile
        ? resolve(host.turnstile)
        : reject(new Error("not turnstile"))
    script.onerror = () => reject(new Error("script blocked"))
  })
  host.document.head.appendChild(script)
  try {
    return await inTime(loaded)
  } catch (error) {
    script.remove()
    loading.delete(host)
    throw error
  }
}

/** Loaded once per page; after a failure, the next call tries again. */
export function loadTurnstile(host: ScriptHost): Promise<Turnstile> {
  const now = loading.get(host) ?? load(host)
  loading.set(host, now)
  return now
}
