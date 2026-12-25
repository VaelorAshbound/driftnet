// Asks a model, and never spends more than the owner allows (SPEC-foundation
// C4, ADR 0012): set the worst case aside, ask once, write down what it cost.
import type { StepResult, ToolSet } from "ai"
import { z } from "zod"
import type { AuthDatabase } from "../auth/adapter.ts"
import { sharedError } from "../api/errors.ts"
import { hashOf } from "../idempotency/claim.ts"
import { log } from "../log.ts"
import { readCaps } from "./caps.ts"
import { newMark, promptWithin, ruleFor } from "./clean.ts"
import type { AiAccess, AiTask } from "./define.ts"
import { reserve, settle } from "./ledger.ts"
import { centsOf, microsOf } from "./money.ts"

/** Well before the ledger takes it for lost (LOST_MS). */
const TIMEOUT_MS = 5 * 60 * 1000

export type AiAnswer<O> =
  | { ok: true; output: O; costCents: number }
  | {
      ok: false
      reason:
        | "SPEND_CAP_REACHED"
        | "INPUT_TOO_LARGE"
        | "INVALID_OUTPUT"
        | "UPSTREAM_FAILED"
      costCents: number
    }

/** What the provider adds: dollars, and less than a cent as a rule. */
const Cost = z.object({
  openrouter: z.object({ usage: z.object({ cost: z.number().nonnegative() }) }),
})
const costOf = ({ providerMetadata }: StepResult<ToolSet>) => {
  const { data } = Cost.safeParse(providerMetadata)
  return data && Math.ceil(data.openrouter.usage.cost * 1_000_000)
}

/** It was turned away at the door: that costs nothing. A timeout (408) says
 *  nothing about what happened inside. */
const isRefusal = (status: number | undefined) =>
  status !== undefined && status >= 400 && status < 500 && status !== 408

async function ask<I, O>(
  task: AiTask<I, O>,
  model: Awaited<ReturnType<AiAccess["model"]>>,
  { instructions, prompt }: { instructions: string; prompt: string },
  signal: AbortSignal | undefined
) {
  // Here, so that a Worker that asks nothing doesn't load it.
  const { APICallError, generateText, Output } = await import("ai")
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  // Comes before the answer is parsed: one that makes no sense costs too.
  let answered: StepResult<ToolSet> | undefined
  try {
    const { output } = await generateText({
      model,
      instructions,
      prompt,
      output: Output.object({ schema: task.output }),
      maxOutputTokens: task.maxOutputTokens,
      // Each would be another call that nobody set anything aside for.
      maxRetries: 0,
      abortSignal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      onStepEnd: (step) => {
        answered = step
      },
    })
    return { answered, output: { value: output as O } }
  } catch (error) {
    const isFree =
      !answered && APICallError.isInstance(error) && isRefusal(error.statusCode)
    // Its message can hold what was asked: only its name.
    const why = error instanceof Error ? error.name : "unknown"
    return { answered, isFree, why }
  }
}

/** What the model said, as it is kept. Not what the task made of it: that
 *  can't be read a second time. And as text in the JSON: Postgres refuses
 *  some of what a model can say (\u0000, half a character), but not its
 *  escaped form. */
const Kept = z.object({ said: z.string() })
function kept(text: string): z.infer<typeof Kept> | undefined {
  try {
    return { said: JSON.stringify(JSON.parse(text)) }
  } catch {
    // The SDK found the answer elsewhere. Not kept is better than lost.
    return undefined
  }
}

/** Undefined: the task has changed since, and has no use for it. */
async function reread<I, O>(task: AiTask<I, O>, answer: unknown) {
  const { said } = Kept.parse(answer)
  return (await task.output.safeParseAsync(JSON.parse(said))).data
}

/** The answer is here and paid for: whatever becomes of the note about it, it
 *  isn't lost. Without one, all that was set aside counts. */
async function writeDown(
  db: AuthDatabase,
  { id, task }: { id: string; task: string },
  cost: Parameters<typeof settle>[2],
  said: string | undefined
) {
  const answer = said === undefined ? undefined : kept(said)
  const write = () => settle(db, id, { ...cost, ...(answer && { answer }) })
  try {
    await write().catch(write)
  } catch {
    log.error("spend.cost.unrecorded", { task })
  }
}

/** `signal`: the job's. Asked again with the same key it gives the same
 *  answer, for a week, and costs nothing; one that is still on its way is a
 *  CONFLICT. */
export async function runAi<I, O>(
  { db, ai }: { db: AuthDatabase; ai: AiAccess },
  task: AiTask<I, O>,
  input: I,
  { idempotencyKey, signal }: { idempotencyKey: string; signal?: AbortSignal }
): Promise<AiAnswer<O>> {
  const refused = (reason: "SPEND_CAP_REACHED" | "INPUT_TOO_LARGE") => {
    log.warn("ai.call.refused", { task: task.id, reason })
    return { ok: false, reason, costCents: 0 } as const
  }
  const mark = newMark()
  const instructions = `${task.instructions}\n\n${ruleFor(mark)}`
  const prompt = promptWithin(
    task.maxInputChars - instructions.length,
    mark,
    task.prompt(task.input.parse(input))
  )
  if (prompt === undefined) return refused("INPUT_TOO_LARGE")

  const caps = await readCaps(db, task)
  // Before anything is set aside: without a key this throws.
  const worstMicros = microsOf(task.worstCaseCents)
  const model = await ai.model(caps.model, {
    // Millionths of a dollar per token are dollars per million.
    maxOutputPrice: worstMicros / task.maxOutputTokens,
  })
  const reserved = await reserve(
    db,
    {
      task: task.id,
      key: idempotencyKey,
      // Without the mark: it is another at each try.
      inputHash: await hashOf(prompt.replaceAll(mark, "")),
      model: caps.model,
    },
    worstMicros,
    caps
  )
  if (reserved.outcome === "in-flight") throw sharedError("CONFLICT")
  if (reserved.outcome === "other-input")
    throw sharedError("IDEMPOTENCY_KEY_REUSED")
  if (reserved.outcome === "capped") {
    log.warn("spend.cap.reached", { task: task.id, capCents: caps.monthCents })
    return refused("SPEND_CAP_REACHED")
  }
  if (reserved.outcome === "answered") {
    log.info("ai.call.replayed", { task: task.id })
    const output = await reread(task, reserved.answer)
    return output === undefined
      ? { ok: false, reason: "INVALID_OUTPUT", costCents: 0 }
      : { ok: true, output, costCents: 0 }
  }

  const { id } = reserved
  if (!id) throw new Error("a reservation has an id")

  const { answered, output, isFree, why } = await ask(
    task,
    model,
    { instructions, prompt },
    signal
  )
  const micros = isFree ? 0 : answered && costOf(answered)
  const tokens = {
    inputTokens: answered?.usage.inputTokens,
    outputTokens: answered?.usage.outputTokens,
  }
  await writeDown(
    db,
    { id, task: task.id },
    { ...tokens, micros },
    output && answered?.text
  )
  const outcome = output
    ? "ok"
    : answered
      ? "INVALID_OUTPUT"
      : "UPSTREAM_FAILED"
  const costCents = centsOf(micros ?? worstMicros)
  log[output ? "info" : "warn"]("ai.call.finished", {
    task: task.id,
    model: caps.model,
    ...tokens,
    outcome,
    costCents,
    costMicros: micros ?? worstMicros,
    isCostKnown: micros !== undefined,
    ...(why && { why }),
  })
  if (micros !== undefined && micros > worstMicros)
    log.error("spend.reservation.exceeded", { task: task.id, costCents })
  return output
    ? { ok: true, output: output.value, costCents }
    : { ok: false, reason: outcome as "INVALID_OUTPUT", costCents }
}
