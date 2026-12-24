import { CodeStep } from "./code-step"
import type { LaterStepProps } from "./flow"
import { ForgotStep, SentStep } from "./forgot-steps"

/** The steps that the first look at the page does without
 *  (.size-limit.mjs): sign-in.tsx says where they are, and flow.ts gets them
 *  before it goes there. */
export function LaterStep({
  state,
  onSubmit,
  humanCheckIn,
  go,
}: LaterStepProps) {
  const { step } = state
  switch (step) {
    case "code":
    case "backup":
      return <CodeStep key={step} {...{ step, state, onSubmit, go }} />
    case "forgot":
      return <ForgotStep {...{ state, onSubmit, humanCheckIn }} />
    case "sent":
      return <SentStep go={go} />
    default:
      return null
  }
}
