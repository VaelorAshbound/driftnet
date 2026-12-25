import { z } from "zod"
import { type AiAccess, timedFetch } from "#/modules/foundation"

const KEY_URL = "https://openrouter.ai/api/v1/key"
const Usage = z.object({
  data: z.object({ usage_monthly: z.number().nonnegative() }),
})

/** The models at OpenRouter. `readKey`: OPENROUTER_API_KEY (env.ts), read at
 *  each call. */
export function aiAccess(readKey: () => string | undefined): AiAccess {
  const key = () => {
    const apiKey = readKey()
    if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set")
    return apiKey
  }
  return {
    async model(id, { maxOutputPrice }) {
      const apiKey = key()
      const { createOpenRouter } = await import("@openrouter/ai-sdk-provider")
      const openrouter = createOpenRouter({
        apiKey,
        fetch: (input, init) => timedFetch("openrouter", input, init),
      })
      return openrouter(id, {
        // What it cost, with the answer.
        usage: { include: true },
        provider: {
          // Nobody who keeps what we send, or learns from it.
          data_collection: "deny",
          // Nor one that would ignore the shape we ask for.
          require_parameters: true,
          max_price: { completion: maxOutputPrice },
        },
      })
    },
    async usedThisMonth(signal) {
      const response = await timedFetch("openrouter", KEY_URL, {
        headers: { authorization: `Bearer ${key()}` },
        signal,
      })
      if (!response.ok) throw new Error(`OpenRouter: ${response.status}`)
      const { data } = Usage.parse(await response.json())
      return Math.ceil(data.usage_monthly * 1_000_000)
    },
  }
}
