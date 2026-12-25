// A model that says and costs what a test wants. Nothing goes out.
import { MockLanguageModelV4 } from "ai/test"
import { z } from "zod"
import type { AiAccess, AiTask } from "#/modules/foundation"

type Call = Parameters<MockLanguageModelV4["doGenerate"]>[0]

export type Said = {
  text?: string
  /** The answer, when the provider puts it beside the text. */
  beside?: string
  /** Dollars. Null: it doesn't say. */
  cost?: number | null
}

export const DRAFT = JSON.stringify({ subject: "Your site" })

// Not by defineAiTask: what runs while a file loads can't be told apart from
// its tests, and the mutation test would run all of them for each mutant.
export const draft: AiTask<
  { name: string; page?: string | undefined },
  { subject: string }
> = {
  id: "outreach.test-draft",
  input: z.object({ name: z.string(), page: z.string().optional() }),
  output: z.object({ subject: z.string() }),
  model: "example/small",
  instructions: "Write a subject.",
  prompt: ({ name, page }) => ({ question: `For ${name}.`, material: page }),
  maxInputChars: 400,
  maxOutputTokens: 50,
  worstCaseCents: 1,
}

export function fakeAi(
  answer: (call: Call) => Said | Promise<Said> = () => ({})
) {
  const calls: Call[] = []
  const models: string[] = []
  const ai: AiAccess = {
    async model(id) {
      models.push(id)
      return new MockLanguageModelV4({
        modelId: id,
        async doGenerate(call) {
          calls.push(call)
          const { text = DRAFT, beside, cost = 0.002 } = await answer(call)
          return {
            content: [{ type: "text", text }],
            ...(beside !== undefined && { structuredOutputText: beside }),
            finishReason: { unified: "stop", raw: undefined },
            usage: {
              inputTokens: {
                total: 120,
                noCache: 120,
                cacheRead: undefined,
                cacheWrite: undefined,
              },
              outputTokens: { total: 8, text: 8, reasoning: undefined },
            },
            ...(cost !== null && {
              providerMetadata: { openrouter: { usage: { cost } } },
            }),
            warnings: [],
          }
        },
      })
    },
    usedThisMonth: async () => 0,
  }
  return { ai, calls, models }
}
