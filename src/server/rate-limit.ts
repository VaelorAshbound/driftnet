// Cloudflare rate limit bindings (void.config.ts `ratelimits`): a counter
// per key, per Cloudflare location, best-effort (Workers docs). Used on the
// public routes a stranger could hammer (DN-20, DN-6).

import { log } from "#/modules/foundation"

export type Limiter = {
  limit(options: { key: string }): Promise<{ success: boolean }>
}

/** The rate limit key: the IPv4 address, or the IPv6 /64 network. */
export function rateKey(ip: string | undefined): string {
  if (!ip) return "unknown"
  if (!ip.includes(":")) return ip
  const [head = "", tail = ""] = ip.toLowerCase().split("::")
  const left = head ? head.split(":") : []
  const right = ip.includes("::") && tail ? tail.split(":") : []
  const zeros = Array(Math.max(0, 8 - left.length - right.length)).fill("0")
  const groups = [...left, ...zeros, ...right]
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
  return `${groups.join(":")}::/64`
}

/** Whether this address may go on. When the limiter breaks it is asked once
 *  more; if that breaks too, nobody gets past it (DN-97). */
export async function isUnderLimit(
  limiter: Limiter,
  ip: string | undefined
): Promise<boolean> {
  const ask = () => limiter.limit({ key: rateKey(ip) })
  const { success } = await ask().catch((error: unknown) => {
    log.warn("foundation.rate-limit.failed", { error })
    return ask()
  })
  return success
}

/** Cloudflare rate limit periods are 10 or 60 s; ours are all 60. */
const RETRY_AFTER_SECONDS = 60

/**
 * The shared 429 (SPEC-foundation C0 error shape, plus Retry-After). Never
 * cached: it describes this client at this moment.
 */
export function rateLimited(
  message: string,
  retryAfterSeconds = RETRY_AFTER_SECONDS
): Response {
  return Response.json(
    {
      error: {
        code: "RATE_LIMITED",
        message,
        data: { retryAfterSeconds },
      },
    },
    {
      status: 429,
      headers: {
        "retry-after": String(retryAfterSeconds),
        "cache-control": "no-store",
      },
    }
  )
}
