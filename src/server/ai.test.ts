import { generateText, Output } from "ai"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { z } from "zod"
import { captureLogs } from "#test/support/logs.ts"
import { aiAccess } from "./ai"

const signal = new AbortController().signal

function answering(body: unknown, status = 200) {
  const requests: Request[] = []
  vi.stubGlobal("fetch", async (request: Request) => {
    requests.push(request)
    return Response.json(body, { status })
  })
  return requests
}
afterEach(() => void vi.unstubAllGlobals())

describe("OpenRouter", () => {
  test("a question: who keeps or learns from it is left out", async () => {
    captureLogs()
    const requests = answering({
      id: "gen-1",
      model: "example/small",
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: { role: "assistant", content: '{"subject":"Hi"}' },
        },
      ],
      usage: {
        prompt_tokens: 12,
        completion_tokens: 3,
        total_tokens: 15,
        cost: 0.000_018,
      },
    })
    const model = await aiAccess(() => "test-key").model("example/small", {
      maxOutputPrice: 2.5,
    })
    const { output, finalStep } = await generateText({
      model,
      prompt: "Hello",
      output: Output.object({ schema: z.object({ subject: z.string() }) }),
    })
    expect(output).toEqual({ subject: "Hi" })
    // What runAi reads: a new version that says it elsewhere fails here.
    expect(finalStep.providerMetadata).toMatchObject({
      openrouter: { usage: { cost: 0.000_018 } },
    })
    const [request] = requests
    expect(request?.url).toBe("https://openrouter.ai/api/v1/chat/completions")
    expect(request?.headers.get("authorization")).toBe("Bearer test-key")
    expect(await request?.json()).toMatchObject({
      model: "example/small",
      usage: { include: true },
      provider: {
        data_collection: "deny",
        require_parameters: true,
        max_price: { completion: 2.5 },
      },
      response_format: { type: "json_schema" },
    })
  })

  test("what this month cost, the key in a header", async () => {
    const logs = captureLogs()
    const requests = answering({ data: { usage_monthly: 1.234_567_8 } })
    expect(await aiAccess(() => "test-key").usedThisMonth(signal)).toBe(
      1_234_568
    )
    expect(requests[0]?.url).toBe("https://openrouter.ai/api/v1/key")
    expect(requests[0]?.headers.get("authorization")).toBe("Bearer test-key")
    logs.expectLogged("foundation.fetch.completed", { service: "openrouter" })
  })

  test("no answer, or one that says nothing, is an error", async () => {
    captureLogs()
    const ai = aiAccess(() => "test-key")
    answering({}, 401)
    await expect(ai.usedThisMonth(signal)).rejects.toThrow("OpenRouter: 401")
    answering({ data: {} })
    await expect(ai.usedThisMonth(signal)).rejects.toThrow("usage_monthly")
  })

  test("without a key nothing is asked", async () => {
    const requests = answering({})
    const ai = aiAccess(() => undefined)
    await expect(
      ai.model("example/small", { maxOutputPrice: 1 })
    ).rejects.toThrow("is not set")
    await expect(ai.usedThisMonth(signal)).rejects.toThrow("is not set")
    expect(requests).toEqual([])
  })
})
