import type * as React from "react"
import { cn } from "#/lib/utils"
import { Input } from "./input"

// DN-13 T6, ours: the sign-in code (screens.md, two-factor) as one field,
// not shadcn's Input OTP. Its library writes style attributes into the
// server HTML, which the CSP blocks, so its real input would lose its
// place. One field also takes a pasted code and the phone's one-time-code
// autofill, and reads as one thing to a screen reader. Digits in the title
// type, spaced, on the number pad.
function CodeInput({
  className,
  length = 6,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "maxLength"> & {
  length?: number
}) {
  return (
    <Input
      data-slot="code-input"
      type="text"
      autoComplete="one-time-code"
      inputMode="numeric"
      pattern="[0-9]*"
      maxLength={length}
      spellCheck={false}
      className={cn(
        "py-0 text-center text-title tracking-[0.3em] tabular-nums",
        className
      )}
      {...props}
    />
  )
}

export { CodeInput }
