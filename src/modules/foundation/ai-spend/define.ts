// A question for an AI model (SPEC-foundation C4, ADR 0012).
import type { LanguageModel } from "ai"
import type { z } from "zod"
import type { ModuleId } from "../personal-data.ts"

export type AiTask<I, O> = {
  /** As in "outreach.draft-first-email". */
  id: `${ModuleId}.${string}`
  input: z.ZodType<I>
  output: z.ZodType<O>
  /** Its name at OpenRouter; the settings can name another. */
  model: string
  /** What the model is and does. Ours, and the same for every input. */
  instructions: string
  prompt: (input: I) => {
    question: string
    /** What strangers wrote: a page, a mail. It is cleaned, cut to what still
     *  fits, and marked as something to read, not to obey. */
    material?: string
  }
  /** Of the instructions, question and material together. */
  maxInputChars: number
  maxOutputTokens: number
  /** Set aside before the call: what it costs with all of the above used.
   *  Reckon with up to three tokens for a character (emoji and rare scripts,
   *  and strangers choose them), and with the output's schema, which is sent too. */
  worstCaseCents: number
}

export function defineAiTask<I, O>(task: AiTask<I, O>): AiTask<I, O> {
  const limits = [task.maxInputChars, task.maxOutputTokens, task.worstCaseCents]
  if (limits.some((limit) => !Number.isInteger(limit) || limit < 1))
    throw new RangeError(`${task.id}: its limits are whole numbers from 1`)
  return task
}

/** The way to the models (src/server/ai.ts; tests bring their own). */
export type AiAccess = {
  model: (
    id: string,
    /** Dollars per million tokens it says. A dearer provider isn't asked. */
    limits: { maxOutputPrice: number }
  ) => Promise<LanguageModel>
  /** What OpenRouter says this month has cost, in millionths of a dollar. */
  usedThisMonth: (signal: AbortSignal) => Promise<number>
}
